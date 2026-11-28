package cli

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"strings"

	"github.com/spf13/cobra"
	"golang.org/x/term"
)

// Execute runs the command line.
func Execute() int {
	if err := Root().Execute(); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		return 1
	}
	return 0
}

// Root builds the command tree.
func Root() *cobra.Command {
	root := &cobra.Command{
		Use:           "tm",
		Short:         "Agentic-first task manager, from the terminal",
		SilenceUsage:  true,
		SilenceErrors: true,
	}
	root.AddCommand(initCmd(), taskCmd(), statusCmd(), showCmd(), transitionCmd(), startCmd(), doneCmd(),
		commentCmd(), searchCmd(), promptCmd(), mcpCmd(), hookCmd())
	return root
}

// session loads the config and a client for it.
func session() (Config, *Client, error) {
	c, err := loadConfig()
	if err != nil {
		return c, nil, err
	}
	cl, err := newClient(c)
	return c, cl, err
}

func newKey() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// --- init ---

func initCmd() *cobra.Command {
	var server, email, org, token, space string
	cmd := &cobra.Command{
		Use:   "init",
		Short: "Sign in and save an API token for this machine",
		Long: `Signs in with your email and password, creates an API token limited to
spaces and issues, and saves it (not your password) in the config file.
Pass --token to use an existing API token instead.`,
		RunE: func(cmd *cobra.Command, _ []string) error {
			ctx := cmd.Context()
			in := bufio.NewReader(os.Stdin)
			c, _ := loadConfig()
			if server == "" {
				server = c.Server
			}
			if server == "" {
				server = "http://127.0.0.1:8080"
			}
			cl := &Client{base: strings.TrimRight(server, "/"), http: httpClient}
			if token == "" {
				if email == "" {
					email = prompt(in, "Email: ")
				}
				pw, err := password(in)
				if err != nil {
					return err
				}
				var login struct {
					AccessToken string `json:"access_token"`
				}
				if err := cl.do(ctx, "POST", "/v1/auth/login", map[string]string{"email": email, "password": pw}, &login); err != nil {
					return fmt.Errorf("sign in: %w", err)
				}
				cl.token = login.AccessToken
				defer func() { _ = cl.do(context.WithoutCancel(ctx), "POST", "/v1/auth/logout", nil, nil) }()
			} else {
				cl.token = token
			}
			var me struct {
				User Person `json:"user"`
				Orgs []struct {
					Subdomain string `json:"subdomain"`
					Name      string `json:"name"`
				} `json:"organizations"`
			}
			if err := cl.do(ctx, "GET", "/v1/me", nil, &me); err != nil {
				return err
			}
			if org == "" {
				switch len(me.Orgs) {
				case 0:
					return errors.New("you belong to no organization yet; create one in the web app")
				case 1:
					org = me.Orgs[0].Subdomain
				default:
					for _, o := range me.Orgs {
						fmt.Printf("  %s  %s\n", o.Subdomain, o.Name)
					}
					org = prompt(in, "Organization: ")
				}
			}
			cl.org = org
			if token == "" {
				host, _ := os.Hostname()
				var t struct {
					Token string `json:"token"`
				}
				err := cl.do(ctx, "POST", "org/tokens", map[string]any{
					"name":   "tm on " + host,
					"scopes": AgentScopes, "expires_in_days": 365,
				}, &t)
				if err != nil {
					return fmt.Errorf("create API token: %w", err)
				}
				token = t.Token
			}
			var spaces struct {
				Spaces []struct {
					Key string `json:"key"`
				} `json:"spaces"`
			}
			cl.token = token
			if err := cl.do(ctx, "GET", "org/spaces", nil, &spaces); err != nil {
				return err
			}
			if space == "" && len(spaces.Spaces) == 1 {
				space = spaces.Spaces[0].Key
			}
			if err := saveConfig(Config{Server: cl.base, Org: org, Token: token, Space: strings.ToUpper(space)}); err != nil {
				return err
			}
			p, _ := configPath()
			fmt.Printf("Signed in as %s in %s. Saved to %s\n", me.User.DisplayName, org, p)
			if space == "" {
				fmt.Println("Tip: set a default space with `tm init --space KEY` or TM_SPACE, or pass --space to `tm task`.")
			}
			return nil
		},
	}
	f := cmd.Flags()
	f.StringVar(&server, "server", "", "API URL (default http://127.0.0.1:8080)")
	f.StringVar(&email, "email", "", "account email")
	f.StringVar(&org, "org", "", "organization subdomain")
	f.StringVar(&token, "token", "", "use this API token instead of signing in")
	f.StringVar(&space, "space", "", "default space key for new tasks")
	return cmd
}

func prompt(in *bufio.Reader, label string) string {
	fmt.Fprint(os.Stderr, label)
	s, _ := in.ReadString('\n')
	return strings.TrimSpace(s)
}

func password(in *bufio.Reader) (string, error) {
	if v := os.Getenv("TM_PASSWORD"); v != "" {
		return v, nil
	}
	fd := int(os.Stdin.Fd())
	if !term.IsTerminal(fd) {
		return prompt(in, ""), nil
	}
	fmt.Fprint(os.Stderr, "Password: ")
	b, err := term.ReadPassword(fd)
	fmt.Fprintln(os.Stderr)
	return string(b), err
}

// --- task ---

func taskCmd() *cobra.Command {
	var in CreateInput
	var desc, priority, parent string
	var subs []string
	var assignMe, start bool
	cmd := &cobra.Command{
		Use:   `task "title"`,
		Short: "Create a task and print its key",
		Example: `  tm task "Build the export"
  tm task "Checkout v2" -t Story --sub "API" --sub "UI" --start`,
		Args: cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := cmd.Context()
			c, cl, err := session()
			if err != nil {
				return err
			}
			if in.Space == "" {
				in.Space = c.Space
			}
			if in.Space == "" {
				return errors.New("which space? pass --space KEY or set a default with `tm init --space KEY`")
			}
			in.Title = args[0]
			in.Description, in.Priority, in.Parent = opt(desc), opt(priority), opt(parent)
			if assignMe || start {
				me, err := cl.me(ctx)
				if err != nil {
					return err
				}
				in.AssigneeID = &me.ID
			}
			is, err := cl.create(ctx, in, newKey())
			if err != nil {
				return err
			}
			keys := []string{is.Key}
			for _, s := range subs {
				sub, err := cl.create(ctx, CreateInput{Space: is.Space, Title: s, Type: "Sub-task", Parent: &is.Key, AssigneeID: in.AssigneeID}, newKey())
				if err != nil {
					return fmt.Errorf("%s created, but sub-task %q failed: %w", is.Key, s, err)
				}
				keys = append(keys, sub.Key)
			}
			if start {
				if _, err := cl.transitionTo(ctx, is.Key, "in_progress", ""); err != nil {
					return err
				}
				c.Active = is.Key
				if err := saveConfig(c); err != nil {
					return err
				}
			}
			fmt.Println(strings.Join(keys, "\n"))
			return nil
		},
	}
	f := cmd.Flags()
	f.StringVarP(&in.Space, "space", "s", "", "space key (default from config)")
	f.StringVarP(&in.Type, "type", "t", "", "issue type (default Task)")
	f.StringVarP(&desc, "desc", "d", "", "description (markdown)")
	f.StringVarP(&priority, "priority", "p", "", "priority name")
	f.StringVar(&parent, "parent", "", "parent issue key")
	f.StringSliceVarP(&in.Labels, "label", "l", nil, "labels (repeatable)")
	f.StringArrayVar(&subs, "sub", nil, "also create a sub-task with this title (repeatable)")
	f.BoolVar(&assignMe, "me", false, "assign to me")
	f.BoolVar(&start, "start", false, "assign to me, move to in progress and make it the active task")
	return cmd
}

func opt(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// --- status ---

func statusCmd() *cobra.Command {
	var all, done bool
	var space string
	cmd := &cobra.Command{
		Use:   "status",
		Short: "Show your open tasks as a tree",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, cl, err := session()
			if err != nil {
				return err
			}
			cr := Criteria{StatusCategories: []string{"in_progress", "todo"}}
			if !all {
				cr.Assignees = []string{"me"}
			}
			if done {
				cr.StatusCategories = append(cr.StatusCategories, "done")
			}
			if space != "" {
				cr.Spaces = []string{space}
			}
			var cards []Card
			cursor := ""
			for range 5 { // at most 500 issues
				res, err := cl.searchRanked(cmd.Context(), cr, cursor)
				if err != nil {
					return err
				}
				cards = append(cards, res.Issues...)
				if res.Next == nil {
					break
				}
				cursor = *res.Next
			}
			printTree(os.Stdout, cards, c.Active, all)
			return nil
		},
	}
	cmd.Flags().BoolVarP(&all, "all", "a", false, "everyone's tasks, not only yours")
	cmd.Flags().BoolVar(&done, "done", false, "include recently finished tasks")
	cmd.Flags().StringVarP(&space, "space", "s", "", "only this space")
	return cmd
}

func (c *Client) searchRanked(ctx context.Context, cr Criteria, cursor string) (SearchResult, error) {
	var out SearchResult
	err := c.do(ctx, "POST", "org/search", map[string]any{"criteria": cr, "limit": 100, "cursor": cursor, "order": "rank"}, &out)
	return out, err
}

// printTree shows issues under their parents, in-progress work first. A
// parent outside the list becomes a plain heading.
func printTree(w io.Writer, cards []Card, active string, showAssignee bool) {
	if len(cards) == 0 {
		fmt.Fprintln(w, "Nothing open. Create one with: tm task \"…\"")
		return
	}
	rank := map[string]int{"in_progress": 0, "todo": 1, "done": 2}
	slices.SortStableFunc(cards, func(a, b Card) int { return rank[a.Status.Category] - rank[b.Status.Category] })
	kids, titles := map[string][]Card{}, map[string]string{}
	var roots []string
	for _, c := range cards {
		if c.Parent == nil {
			roots = append(roots, c.Key)
			continue
		}
		pk := c.Parent.Key
		if _, seen := kids[pk]; !seen && !inGroup(cards, pk) {
			roots, titles[pk] = append(roots, pk), c.Parent.Title
		}
		kids[pk] = append(kids[pk], c)
	}
	var walk func(key, indent string)
	walk = func(key, indent string) {
		ks := kids[key]
		for i, ch := range ks {
			branch, next := "├─ ", "│  "
			if i == len(ks)-1 {
				branch, next = "└─ ", "   "
			}
			fmt.Fprintln(w, indent+branch+line(ch, active, showAssignee))
			walk(ch.Key, indent+next)
		}
	}
	for _, k := range roots {
		if i := slices.IndexFunc(cards, func(c Card) bool { return c.Key == k }); i >= 0 {
			fmt.Fprintln(w, line(cards[i], active, showAssignee))
		} else {
			fmt.Fprintf(w, "%s %s\n", k, titles[k])
		}
		walk(k, "")
	}
}

func inGroup(g []Card, key string) bool {
	return slices.ContainsFunc(g, func(c Card) bool { return c.Key == key })
}

func line(c Card, active string, who bool) string {
	s := fmt.Sprintf("%-9s %s", c.Key, c.Title)
	var tags []string
	if c.Status.Name != "" {
		tags = append(tags, c.Status.Name)
	}
	if c.Type != "" && c.Type != "Task" && c.Type != "Sub-task" {
		tags = append(tags, c.Type)
	}
	if who && c.Assignee != nil {
		tags = append(tags, "@"+c.Assignee.DisplayName)
	}
	if len(tags) > 0 {
		s += "  [" + strings.Join(tags, ", ") + "]"
	}
	if c.Key == active {
		s += "  ← active"
	}
	return s
}

// --- show, transition, start, done, comment, search ---

func showCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "show KEY",
		Short: "Show an issue with its sub-tasks and latest comments",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			_, cl, err := session()
			if err != nil {
				return err
			}
			out, err := issueText(cmd.Context(), cl, args[0], 5)
			if err != nil {
				return err
			}
			fmt.Print(out)
			return nil
		},
	}
}

func transitionCmd() *cobra.Command {
	var note string
	cmd := &cobra.Command{
		Use:   `transition KEY "Status"`,
		Short: "Move an issue to another status",
		Example: `  tm transition PAY-1 "In Progress"
  tm transition PAY-1 Done -m "Shipped behind the flag"`,
		Args: cobra.ExactArgs(2),
		RunE: func(cmd *cobra.Command, args []string) error {
			_, cl, err := session()
			if err != nil {
				return err
			}
			is, err := cl.transition(cmd.Context(), args[0], args[1], note)
			if err != nil {
				return err
			}
			fmt.Printf("%s → %s\n", is.Key, is.Status.Name)
			return nil
		},
	}
	cmd.Flags().StringVarP(&note, "comment", "m", "", "add this comment with the move")
	return cmd
}

func startCmd() *cobra.Command {
	return &cobra.Command{
		Use:   "start KEY",
		Short: "Assign an issue to you, move it to in progress and make it the active task",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := cmd.Context()
			c, cl, err := session()
			if err != nil {
				return err
			}
			me, err := cl.me(ctx)
			if err != nil {
				return err
			}
			is, err := cl.issue(ctx, args[0])
			if err != nil {
				return err
			}
			if is.Assignee == nil || is.Assignee.ID != me.ID {
				if err := cl.do(ctx, "PATCH", "org/issues/"+esc(is.Key), map[string]any{"assignee_id": me.ID}, nil); err != nil {
					return err
				}
			}
			if is, err = cl.transitionTo(ctx, is.Key, "in_progress", ""); err != nil {
				return err
			}
			c.Active = is.Key
			if err := saveConfig(c); err != nil {
				return err
			}
			fmt.Printf("%s %s  [%s]  ← active\n", is.Key, is.Title, is.Status.Name)
			return nil
		},
	}
}

func doneCmd() *cobra.Command {
	var note string
	cmd := &cobra.Command{
		Use:   "done [KEY]",
		Short: "Finish an issue (default: the active one)",
		Args:  cobra.MaximumNArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			ctx := cmd.Context()
			c, cl, err := session()
			if err != nil {
				return err
			}
			key := c.Active
			if len(args) == 1 {
				key = args[0]
			}
			if key == "" {
				return errors.New("no active task; pass a key")
			}
			if err := flushTracked(ctx, cl, key); err != nil {
				return err
			}
			is, err := cl.transitionTo(ctx, key, "done", note)
			if err != nil {
				return err
			}
			if strings.EqualFold(c.Active, is.Key) || strings.EqualFold(c.Active, key) {
				c.Active = ""
				if err := saveConfig(c); err != nil {
					return err
				}
			}
			fmt.Printf("%s → %s\n", is.Key, is.Status.Name)
			return nil
		},
	}
	cmd.Flags().StringVarP(&note, "comment", "m", "", "add this comment with the move")
	return cmd
}

func commentCmd() *cobra.Command {
	return &cobra.Command{
		Use:   `comment KEY "text"`,
		Short: "Comment on an issue (markdown)",
		Args:  cobra.ExactArgs(2),
		RunE: func(cmd *cobra.Command, args []string) error {
			_, cl, err := session()
			if err != nil {
				return err
			}
			return cl.comment(cmd.Context(), args[0], args[1])
		},
	}
}

func searchCmd() *cobra.Command {
	var cr Criteria
	var mine bool
	var limit int
	cmd := &cobra.Command{
		Use:   "search [words]",
		Short: "Find issues across spaces, newest first",
		Example: `  tm search refund
  tm search --type Bug --category todo,in_progress --mine`,
		RunE: func(cmd *cobra.Command, args []string) error {
			_, cl, err := session()
			if err != nil {
				return err
			}
			cr.Text = strings.Join(args, " ")
			if mine {
				cr.Assignees = []string{"me"}
			}
			res, err := cl.search(cmd.Context(), cr, limit, "")
			if err != nil {
				return err
			}
			for _, c := range res.Issues {
				fmt.Println(line(c, "", true))
			}
			if res.Next != nil {
				fmt.Fprintf(os.Stderr, "(more results; raise --limit)\n")
			}
			return nil
		},
	}
	f := cmd.Flags()
	f.StringSliceVarP(&cr.Spaces, "space", "s", nil, "space keys")
	f.StringSliceVarP(&cr.Types, "type", "t", nil, "issue types")
	f.StringSliceVar(&cr.Statuses, "status", nil, "status names")
	f.StringSliceVar(&cr.StatusCategories, "category", nil, "todo, in_progress, done")
	f.StringSliceVarP(&cr.Labels, "label", "l", nil, "labels")
	f.BoolVar(&mine, "mine", false, "assigned to me")
	f.IntVarP(&limit, "limit", "n", 25, "at most this many (1-100)")
	return cmd
}
