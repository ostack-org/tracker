package cli

import (
	"context"
	"fmt"
	"strings"
)

// Agents pay for every token they read, so text output is compact and
// long fields are cut, with a pointer to the full content.
const (
	maxDescription = 4000
	maxComment     = 1500
)

func clip(s string, n int, more string) string {
	if len(s) <= n {
		return s
	}
	cut := n
	for cut > 0 && s[cut]&0xC0 == 0x80 { // do not split a UTF-8 rune
		cut--
	}
	return s[:cut] + "\n… [cut; " + more + "]"
}

// cardLine is one issue on one line: key, title and the facts that matter.
func cardLine(c Card) string {
	parts := []string{c.Key, c.Title, c.Status.Name}
	if c.Type != "" {
		parts = append(parts, c.Type)
	}
	if c.Priority != nil {
		parts = append(parts, *c.Priority)
	}
	if c.Assignee != nil {
		parts = append(parts, "@"+c.Assignee.DisplayName)
	} else {
		parts = append(parts, "unassigned")
	}
	if c.Parent != nil {
		parts = append(parts, "parent "+c.Parent.Key)
	}
	return strings.Join(parts, " | ")
}

// issueText renders an issue with its sub-tasks and the latest comments.
// With full set, the description is not cut.
func issueText(ctx context.Context, cl *Client, key string, comments int, full ...bool) (string, error) {
	is, err := cl.issue(ctx, key)
	if err != nil {
		return "", err
	}
	var b strings.Builder
	fmt.Fprintf(&b, "%s: %s\n", is.Key, is.Title)
	fmt.Fprintf(&b, "Type: %s | Status: %s (%s)", is.Type.Name, is.Status.Name, is.Status.Category)
	if is.Priority != nil {
		fmt.Fprintf(&b, " | Priority: %s", is.Priority.Name)
	}
	if is.Resolution != nil {
		fmt.Fprintf(&b, " | Resolution: %s", is.Resolution.Name)
	}
	b.WriteString("\n")
	who := func(p *Person) string {
		if p == nil {
			return "nobody"
		}
		return p.DisplayName
	}
	fmt.Fprintf(&b, "Assignee: %s | Reporter: %s | Version: %d | Updated: %s\n", who(is.Assignee), who(is.Reporter), is.Version, is.UpdatedAt.Format("2006-01-02 15:04"))
	if len(is.Labels) > 0 {
		fmt.Fprintf(&b, "Labels: %s\n", strings.Join(is.Labels, ", "))
	}
	if is.DueDate != nil {
		fmt.Fprintf(&b, "Due: %s\n", *is.DueDate)
	}
	if is.Parent != nil {
		fmt.Fprintf(&b, "Parent: %s %s\n", is.Parent.Key, is.Parent.Title)
	}
	if is.Description != nil && *is.Description != "" {
		d := *is.Description
		if len(full) == 0 || !full[0] {
			d = clip(d, maxDescription, "read resource issue://"+is.Key+" for all of it")
		}
		fmt.Fprintf(&b, "\nDescription:\n%s\n", d)
	}
	if len(is.Children) > 0 {
		fmt.Fprintf(&b, "\nChildren (%d):\n", len(is.Children))
		for _, c := range is.Children {
			fmt.Fprintf(&b, "- %s %s [%s]\n", c.Key, c.Title, c.Status)
		}
	}
	if comments > 0 {
		var cs struct {
			Comments []Comment `json:"comments"`
		}
		if err := cl.do(ctx, "GET", "org/issues/"+esc(is.Key)+"/comments", nil, &cs); err != nil {
			return "", err
		}
		if n := len(cs.Comments); n > 0 {
			start := max(0, n-comments)
			fmt.Fprintf(&b, "\nComments (latest %d of %d):\n", n-start, n)
			for _, c := range cs.Comments[start:] {
				fmt.Fprintf(&b, "- %s, %s: %s\n", who(c.Author), c.CreatedAt.Format("2006-01-02 15:04"), clip(c.Body, maxComment, "comment continues"))
			}
		}
	}
	return b.String(), nil
}

type Board struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Type    string `json:"type"`
	Space   string `json:"space"`
	Request string `json:"request"`
	Columns []struct {
		ID     string `json:"id"`
		Name   string `json:"name"`
		WipMax *int32 `json:"wip_max"`
	} `json:"columns"`
}

// boardText renders a board's columns and cards.
func boardText(ctx context.Context, cl *Client, id string, perColumn int) (string, error) {
	var bd Board
	if err := cl.do(ctx, "GET", "org/boards/"+esc(id), nil, &bd); err != nil {
		return "", err
	}
	var res struct {
		Cards  []Card `json:"cards"`
		Sprint *struct {
			Name  string  `json:"name"`
			Goal  *string `json:"goal"`
			EndAt *string `json:"end_at"`
		} `json:"sprint"`
		Truncated bool `json:"truncated"`
	}
	if err := cl.do(ctx, "GET", "org/boards/"+esc(id)+"/cards", nil, &res); err != nil {
		return "", err
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Board %q (%s, space %s, id %s)\n", bd.Name, bd.Type, bd.Space, bd.ID)
	if bd.Request != "" {
		fmt.Fprintf(&b, "Shows: %s\n", bd.Request)
	}
	if res.Sprint != nil {
		fmt.Fprintf(&b, "Sprint: %s", res.Sprint.Name)
		if res.Sprint.Goal != nil && *res.Sprint.Goal != "" {
			fmt.Fprintf(&b, " (goal: %s)", *res.Sprint.Goal)
		}
		if res.Sprint.EndAt != nil {
			fmt.Fprintf(&b, ", ends %.10s", *res.Sprint.EndAt)
		}
		b.WriteString("\n")
	} else if bd.Type == "scrum" {
		b.WriteString("No active sprint.\n")
	}
	if bd.Type != "kanban" && bd.Type != "scrum" {
		for i, c := range res.Cards {
			if i == perColumn*3 {
				fmt.Fprintf(&b, "… %d more\n", len(res.Cards)-i)
				break
			}
			b.WriteString("- " + cardLine(c) + "\n")
		}
		return b.String(), nil
	}
	for _, col := range bd.Columns {
		var in []Card
		for _, c := range res.Cards {
			if c.ColumnID != nil && *c.ColumnID == col.ID {
				in = append(in, c)
			}
		}
		fmt.Fprintf(&b, "\n## %s (%d", col.Name, len(in))
		if col.WipMax != nil {
			fmt.Fprintf(&b, "/%d WIP", *col.WipMax)
		}
		b.WriteString(")\n")
		for i, c := range in {
			if i == perColumn {
				fmt.Fprintf(&b, "… %d more\n", len(in)-i)
				break
			}
			b.WriteString("- " + cardLine(c) + "\n")
		}
	}
	if res.Truncated {
		b.WriteString("\n(Board has more issues than shown; narrow with search_issues.)\n")
	}
	return b.String(), nil
}
