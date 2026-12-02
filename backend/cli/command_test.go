package cli

import (
	"bytes"
	"context"
	"reflect"
	"strings"
	"testing"
)

// captured is what the test command was given.
type captured struct {
	args  []string
	space string
	subs  []string
	labs  []string
	me    bool
	n     int
}

// tree is a small command tree like the real one.
func tree(got *captured) *Command {
	root := &Command{Use: "tm", Short: "the root"}
	cmd := &Command{Use: `task "title"`, Short: "make a task", Args: ExactArgs(1),
		RunE: func(_ *Command, args []string) error { got.args = args; return nil }}
	f := cmd.Flags()
	f.StringVarP(&got.space, "space", "s", "", "space key")
	f.StringArrayVar(&got.subs, "sub", nil, "sub-task")
	f.StringSliceVarP(&got.labs, "label", "l", nil, "labels")
	f.BoolVar(&got.me, "me", false, "mine")
	f.IntVarP(&got.n, "limit", "n", 25, "how many")
	root.AddCommand(cmd, &Command{Use: "status", Short: "show status", Args: NoArgs})
	return root
}

func TestFlagsMayFollowArguments(t *testing.T) {
	var got captured
	var out bytes.Buffer
	err := tree(&got).Run(context.Background(),
		[]string{"task", "Build it", "--sub", "API", "--sub=UI,x", "-s", "PAY", "-l", "a,b", "--label=c", "--me", "-n", "7"}, &out)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got.args, []string{"Build it"}) || got.space != "PAY" || !got.me || got.n != 7 ||
		!reflect.DeepEqual(got.subs, []string{"API", "UI,x"}) || !reflect.DeepEqual(got.labs, []string{"a", "b", "c"}) {
		t.Fatalf("got %+v", got)
	}
}

func TestDoubleDashEndsFlags(t *testing.T) {
	var got captured
	if err := tree(&got).Run(context.Background(), []string{"task", "--", "--me"}, &bytes.Buffer{}); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got.args, []string{"--me"}) || got.me {
		t.Fatalf("got %+v", got)
	}
}

func TestMistakesAreReported(t *testing.T) {
	var got captured
	for name, args := range map[string][]string{
		"unknown command":    {"nope"},
		"unknown flag":       {"task", "x", "--nope"},
		"missing argument":   {"task"},
		"extra argument":     {"task", "a", "b"},
		"no arguments":       {"status", "x"},
		"bad number":         {"task", "x", "-n", "many"},
		"flag without value": {"task", "x", "--space"},
	} {
		if err := tree(&got).Run(context.Background(), args, &bytes.Buffer{}); err == nil {
			t.Errorf("%s: no error", name)
		}
	}
}

func TestHelp(t *testing.T) {
	var got captured
	for _, args := range [][]string{{}, {"help"}, {"--help"}} {
		var out bytes.Buffer
		if err := tree(&got).Run(context.Background(), args, &out); err != nil || !strings.Contains(out.String(), "make a task") {
			t.Errorf("%v: %v %q", args, err, out.String())
		}
	}
	for _, args := range [][]string{{"help", "task"}, {"task", "--help"}, {"task", "-h"}} {
		var out bytes.Buffer
		err := tree(&got).Run(context.Background(), args, &out)
		if err != nil || !strings.Contains(out.String(), "-s, --space string") || !strings.Contains(out.String(), "(default 25)") {
			t.Errorf("%v: %v %q", args, err, out.String())
		}
		if got.args != nil {
			t.Errorf("%v ran the command", args)
		}
	}
}
