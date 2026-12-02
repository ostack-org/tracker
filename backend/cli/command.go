package cli

// A small command line framework on the standard library's flag package: a
// tree of commands, flags with short names, and help. It does what `tm` needs
// and no more.

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"slices"
	"strconv"
	"strings"
)

// Command is `tm` or one of its subcommands.
type Command struct {
	// Use is the name, then how its arguments read: `task "title"`.
	Use     string
	Short   string
	Long    string
	Example string
	// Args checks the positional arguments; nil accepts any.
	Args func(args []string) error
	// RunE does the work. Commands that only group others leave it nil.
	RunE func(cmd *Command, args []string) error

	flags *Flags
	subs  []*Command
	ctx   context.Context
	out   io.Writer
}

// Name is the first word of Use.
func (c *Command) Name() string {
	name, _, _ := strings.Cut(c.Use, " ")
	return name
}

// Context is what the command was started with; cancelling it stops the work.
func (c *Command) Context() context.Context { return c.ctx }

// Flags are the command's own options.
func (c *Command) Flags() *Flags {
	if c.flags == nil {
		c.flags = newFlags(c.Name())
	}
	return c.flags
}

func (c *Command) AddCommand(subs ...*Command) { c.subs = append(c.subs, subs...) }

// Execute runs the command with the process's arguments and standard output.
func (c *Command) Execute() error {
	return c.Run(context.Background(), os.Args[1:], os.Stdout)
}

// Run finds the subcommand the arguments name and runs it. Help goes to out.
func (c *Command) Run(ctx context.Context, args []string, out io.Writer) error {
	c.ctx, c.out = ctx, out
	if len(c.subs) > 0 {
		if len(args) == 0 {
			c.help(out)
			return nil
		}
		name, rest := args[0], args[1:]
		if name == "help" || name == "-h" || name == "--help" || name == "-help" {
			if len(rest) > 0 {
				if sub := c.sub(rest[0]); sub != nil {
					sub.help(out)
					return nil
				}
			}
			c.help(out)
			return nil
		}
		sub := c.sub(name)
		if sub == nil {
			return fmt.Errorf("unknown command %q for %q; run `%s help` to list them", name, c.Name(), c.Name())
		}
		return sub.run(ctx, rest, out)
	}
	return c.run(ctx, args, out)
}

func (c *Command) sub(name string) *Command {
	i := slices.IndexFunc(c.subs, func(s *Command) bool { return s.Name() == name })
	if i < 0 {
		return nil
	}
	return c.subs[i]
}

func (c *Command) run(ctx context.Context, args []string, out io.Writer) error {
	c.ctx, c.out = ctx, out
	args, err := c.Flags().parse(args)
	if errors.Is(err, flag.ErrHelp) {
		c.help(out)
		return nil
	}
	if err != nil {
		return fmt.Errorf("%s: %w (see `tm %s --help`)", c.Name(), err, c.Name())
	}
	if c.Args != nil {
		if err := c.Args(args); err != nil {
			return fmt.Errorf("%s: %w (usage: tm %s)", c.Name(), err, c.Use)
		}
	}
	if c.RunE == nil {
		c.help(out)
		return nil
	}
	return c.RunE(c, args)
}

func (c *Command) help(w io.Writer) {
	if len(c.subs) > 0 { // the root
		fmt.Fprintf(w, "%s\n\nUsage:\n  %s <command> [flags]\n\nCommands:\n", c.Short, c.Name())
		for _, s := range c.subs {
			fmt.Fprintf(w, "  %-12s %s\n", s.Name(), s.Short)
		}
		fmt.Fprintf(w, "\nRun `%s help <command>` for a command's flags.\n", c.Name())
		return
	}
	text := c.Long
	if text == "" {
		text = c.Short
	}
	fmt.Fprintf(w, "%s\n\nUsage:\n  tm %s [flags]\n", text, c.Use)
	if c.Example != "" {
		fmt.Fprintf(w, "\nExamples:\n%s\n", c.Example)
	}
	if defs := c.Flags().defs; len(defs) > 0 {
		fmt.Fprintln(w, "\nFlags:")
		for _, d := range defs {
			fmt.Fprintln(w, d.line())
		}
	}
}

// Argument checks for Command.Args.

func NoArgs(args []string) error {
	if len(args) > 0 {
		return fmt.Errorf("takes no arguments, got %d", len(args))
	}
	return nil
}

func ExactArgs(n int) func([]string) error {
	return func(args []string) error {
		if len(args) != n {
			return fmt.Errorf("takes %d argument(s), got %d", n, len(args))
		}
		return nil
	}
}

func MaximumArgs(n int) func([]string) error {
	return func(args []string) error {
		if len(args) > n {
			return fmt.Errorf("takes at most %d argument(s), got %d", n, len(args))
		}
		return nil
	}
}

// Flags are a command's options: `--name`, and `-n` where there is a short name.
type Flags struct {
	set  *flag.FlagSet
	defs []flagDef
}

type flagDef struct{ long, short, kind, def, usage string }

func (d flagDef) line() string {
	names := "    --" + d.long
	if d.short != "" {
		names = "  -" + d.short + ", --" + d.long
	}
	if d.kind != "" {
		names += " " + d.kind
	}
	usage := d.usage
	if d.def != "" {
		usage += " (default " + d.def + ")"
	}
	return fmt.Sprintf("%-28s %s", names, usage)
}

func newFlags(name string) *Flags {
	set := flag.NewFlagSet(name, flag.ContinueOnError)
	set.SetOutput(io.Discard)
	return &Flags{set: set}
}

// parse reads flags wherever they stand among the arguments, as `tm task
// "title" --sub x` needs, and returns the rest. After a bare `--` everything
// is an argument.
func (f *Flags) parse(args []string) ([]string, error) {
	var tail []string
	if i := slices.Index(args, "--"); i >= 0 {
		args, tail = args[:i], args[i+1:]
	}
	var rest []string
	for {
		if err := f.set.Parse(args); err != nil {
			return nil, err
		}
		args = f.set.Args()
		if len(args) == 0 {
			break
		}
		rest, args = append(rest, args[0]), args[1:]
	}
	return append(rest, tail...), nil
}

// names registers one flag under its long name and its short one.
func (f *Flags) names(name, short, kind, def, usage string, register func(name string)) {
	register(name)
	if short != "" {
		register(short)
	}
	f.defs = append(f.defs, flagDef{name, short, kind, def, usage})
}

func (f *Flags) StringVar(p *string, name, def, usage string) { f.StringVarP(p, name, "", def, usage) }

func (f *Flags) StringVarP(p *string, name, short, def, usage string) {
	f.names(name, short, "string", def, usage, func(n string) { f.set.StringVar(p, n, def, usage) })
}

func (f *Flags) BoolVar(p *bool, name string, def bool, usage string) {
	f.names(name, "", "", "", usage, func(n string) { f.set.BoolVar(p, n, def, usage) })
}

func (f *Flags) BoolVarP(p *bool, name, short string, def bool, usage string) {
	f.names(name, short, "", "", usage, func(n string) { f.set.BoolVar(p, n, def, usage) })
}

func (f *Flags) IntVarP(p *int, name, short string, def int, usage string) {
	f.names(name, short, "int", strconv.Itoa(def), usage, func(n string) { f.set.IntVar(p, n, def, usage) })
}

// StringSliceVar is StringSliceVarP without a short name.
func (f *Flags) StringSliceVar(p *[]string, name string, def []string, usage string) {
	f.slice(p, name, "", usage, true)
}

// StringSliceVarP collects a repeated flag, and a comma-separated list in each.
func (f *Flags) StringSliceVarP(p *[]string, name, short string, def []string, usage string) {
	f.slice(p, name, short, usage, true)
}

// StringArrayVar collects a repeated flag, keeping commas as they are.
func (f *Flags) StringArrayVar(p *[]string, name string, def []string, usage string) {
	f.slice(p, name, "", usage, false)
}

func (f *Flags) slice(p *[]string, name, short, usage string, split bool) {
	v := &listValue{p: p, split: split}
	f.names(name, short, "strings", "", usage, func(n string) { f.set.Var(v, n, usage) })
}

type listValue struct {
	p     *[]string
	split bool
}

func (l *listValue) String() string {
	if l == nil || l.p == nil {
		return ""
	}
	return strings.Join(*l.p, ",")
}

func (l *listValue) Set(s string) error {
	if l.split {
		*l.p = append(*l.p, strings.Split(s, ",")...)
	} else {
		*l.p = append(*l.p, s)
	}
	return nil
}
