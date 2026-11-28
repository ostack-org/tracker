package cli

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/spf13/cobra"
)

// Auto-tracking: coding agents call `tm hook` from their hooks. Each file
// edit is appended to a local log under the active issue (no network, so
// edits stay fast). When the agent stops, the log becomes one comment on
// that issue listing the files touched.

func hookCmd() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "hook",
		Short: "Handle a coding-agent hook event (reads the event JSON on stdin)",
		Long: `Records which files an agent edits under the active task (set with
` + "`tm start KEY`" + `) and posts them as one comment when the agent stops.
At session start it gives the agent the team's core memory and the active task.

Claude Code (.claude/settings.json):

  "hooks": {
    "SessionStart": [{"hooks": [{"type": "command", "command": "tm hook"}]}],
    "PostToolUse": [{"matcher": "Edit|Write|MultiEdit|NotebookEdit",
                     "hooks": [{"type": "command", "command": "tm hook"}]}],
    "Stop": [{"hooks": [{"type": "command", "command": "tm hook"}]}]
  }

It never fails the agent: problems go to stderr and it exits 0.`,
		Args: cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			if err := handleHook(cmd.Context(), os.Stdin, os.Stdout); err != nil {
				fmt.Fprintln(os.Stderr, "tm hook:", err)
			}
			return nil
		},
	}
	return cmd
}

type hookEvent struct {
	Event     string `json:"hook_event_name"`
	Tool      string `json:"tool_name"`
	CWD       string `json:"cwd"`
	ToolInput struct {
		FilePath     string `json:"file_path"`
		NotebookPath string `json:"notebook_path"`
	} `json:"tool_input"`
}

func handleHook(ctx context.Context, r io.Reader, w io.Writer) error {
	var ev hookEvent
	if err := json.NewDecoder(io.LimitReader(r, 1<<20)).Decode(&ev); err != nil {
		return fmt.Errorf("read event: %w", err)
	}
	c, err := loadConfig()
	if err != nil {
		return err
	}
	switch ev.Event {
	case "SessionStart":
		// SessionStart output is added to the agent's context: core memory,
		// then the active task.
		cl, err := newClient(c)
		if err != nil {
			return err
		}
		ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
		defer cancel()
		if core, err := cl.core(ctx, c.Space); err == nil {
			if _, err := fmt.Fprint(w, coreText(core)); err != nil {
				return err
			}
		} else if !noMemoryAccess(err) {
			fmt.Fprintln(os.Stderr, "tm hook: core memory:", err)
		}
		if c.Active == "" {
			return nil
		}
		is, err := cl.issue(ctx, c.Active)
		if err != nil {
			return err
		}
		_, err = fmt.Fprintf(w, "Active task: %s %s [%s]. Comment progress on it with the tasks tools; move it to Done when finished.\n", is.Key, is.Title, is.Status.Name)
		return err
	case "PostToolUse":
		if c.Active == "" {
			return nil
		}
		p := ev.ToolInput.FilePath
		if p == "" {
			p = ev.ToolInput.NotebookPath
		}
		if p == "" {
			return nil
		}
		if ev.CWD != "" {
			if rel, err := filepath.Rel(ev.CWD, p); err == nil && !strings.HasPrefix(rel, "..") {
				p = rel
			}
		}
		return track(c.Active, p)
	case "Stop", "SessionEnd":
		cl, err := newClient(c)
		if err != nil {
			return err
		}
		ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
		defer cancel()
		return flushTracked(ctx, cl, "")
	}
	return nil
}

func trackPath() (string, error) {
	p, err := configPath()
	if err != nil {
		return "", err
	}
	return filepath.Join(filepath.Dir(p), "tracked.log"), nil
}

// track appends one line; small appends are atomic, so parallel agent
// sessions do not interleave.
func track(key, file string) error {
	p, err := trackPath()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
		return err
	}
	f, err := os.OpenFile(p, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = fmt.Fprintf(f, "%s\t%s\n", key, strings.ReplaceAll(file, "\n", " "))
	return err
}

// flushTracked posts the logged files as one comment per issue and keeps
// only the lines it could not post. With only set, other issues stay logged.
func flushTracked(ctx context.Context, cl *Client, only string) error {
	p, err := trackPath()
	if err != nil {
		return err
	}
	// Claim the log by renaming it, so edits during the flush start a new one.
	claimed := p + fmt.Sprintf(".%d", os.Getpid())
	if err := os.Rename(p, claimed); err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	f, err := os.Open(claimed)
	if err != nil {
		return err
	}
	files := map[string][]string{}
	var order, keep []string
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		key, file, ok := strings.Cut(sc.Text(), "\t")
		if !ok {
			continue
		}
		if only != "" && !strings.EqualFold(key, only) {
			keep = append(keep, sc.Text())
			continue
		}
		if _, seen := files[key]; !seen {
			order = append(order, key)
		}
		if !slices.Contains(files[key], file) {
			files[key] = append(files[key], file)
		}
	}
	f.Close()
	var firstErr error
	for _, key := range order {
		fs := files[key]
		slices.Sort(fs)
		var b strings.Builder
		b.WriteString("Files changed by an agent session:\n")
		for i, x := range fs {
			if i == 50 {
				fmt.Fprintf(&b, "- … and %d more\n", len(fs)-i)
				break
			}
			fmt.Fprintf(&b, "- `%s`\n", x)
		}
		if err := cl.comment(ctx, key, b.String()); err != nil {
			if firstErr == nil {
				firstErr = fmt.Errorf("%s: %w", key, err)
			}
			for _, x := range fs {
				keep = append(keep, key+"\t"+x)
			}
		}
	}
	for _, l := range keep {
		key, file, _ := strings.Cut(l, "\t")
		if err := track(key, file); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	if err := os.Remove(claimed); err != nil && firstErr == nil {
		firstErr = err
	}
	return firstErr
}
