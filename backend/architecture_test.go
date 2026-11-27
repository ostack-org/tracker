// Package architecture_test checks the dependency rules in ARCHITECTURE.md.
package architecture_test

import (
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"
)

// roots hold one package per context, named after it.
var roots = []string{"domain", "application", "infrastructure/postgres", "interfaces/http"}

// technical are the infrastructure packages that serve the layers and know
// nothing about any context.
var technical = []string{
	"infrastructure/config", "infrastructure/files/blob", "infrastructure/postgres",
	"infrastructure/postgres/dbtest", "infrastructure/postgres/store", "interfaces/http/httpx",
}

// place says where a package sits: its layer, which is its top directory, and
// the context it belongs to, if any.
func place(dir string) (layer, context string) {
	layer, _, _ = strings.Cut(dir, "/")
	for _, root := range roots {
		if rest, ok := strings.CutPrefix(dir, root+"/"); ok && !slices.Contains(technical, dir) {
			context, _, _ = strings.Cut(rest, "/")
		}
	}
	return layer, context
}

// allowed reports why a package in dir may not import path, or "".
func allowed(dir, path string) string {
	layer, context := place(dir)
	internal, ours := strings.CutPrefix(path, "app/")
	var target, other string
	if ours {
		target, other = place(internal)
	}
	std := !ours && !strings.Contains(strings.Split(path, "/")[0], ".")
	// What the inner layers may use besides our own packages.
	pure := std && !slices.Contains([]string{"net/http", "database/sql", "os", "log"}, path) || path == "github.com/google/uuid"

	if slices.Contains(technical, dir) && ours && target != "shared" && !slices.Contains(technical, internal) {
		return "technical packages know nothing about contexts"
	}
	switch layer {
	case "shared":
		if pure || target == "shared" {
			return ""
		}
		return "shared code depends only on the standard library"
	case "domain":
		if pure || target == "shared" || target == "domain" {
			return ""
		}
		return "a domain depends only on shared code and other domains"
	case "application":
		if pure || target == "shared" || target == "domain" || target == "application" && other == context {
			return ""
		}
		return "use cases depend on domains and reach the outside through ports"
	case "infrastructure":
		if target == "interfaces" || target == "api" {
			return "adapters do not depend on the delivery layer"
		}
	case "interfaces":
		if target == "infrastructure" || target == "api" {
			return "handlers go through use cases, not storage"
		}
	}
	return ""
}

func TestDependencies(t *testing.T) {
	uses := map[string][]string{} // context to the contexts it imports
	checked := 0
	err := filepath.WalkDir(".", func(file string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(file, ".go") || strings.HasSuffix(file, "_test.go") {
			return err
		}
		f, err := parser.ParseFile(token.NewFileSet(), file, nil, parser.ImportsOnly)
		if err != nil {
			return err
		}
		checked++
		dir := filepath.ToSlash(filepath.Dir(file))
		_, context := place(dir)
		for _, spec := range f.Imports {
			path, err := strconv.Unquote(spec.Path.Value)
			if err != nil {
				return err
			}
			if why := allowed(dir, path); why != "" {
				t.Errorf("%s imports %s: %s", file, path, why)
			}
			if internal, ok := strings.CutPrefix(path, "app/"); ok && context != "" {
				if _, other := place(internal); other != "" && other != context && !slices.Contains(uses[context], other) {
					uses[context] = append(uses[context], other)
				}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if checked == 0 {
		t.Fatal("no source files found")
	}
	var reaches func(from, to string, seen map[string]bool) bool
	reaches = func(from, to string, seen map[string]bool) bool {
		for _, next := range uses[from] {
			if next == to || !seen[next] && func() bool { seen[next] = true; return reaches(next, to, seen) }() {
				return true
			}
		}
		return false
	}
	for context := range uses {
		if reaches(context, context, map[string]bool{}) {
			t.Errorf("context %s depends on itself through %v", context, uses[context])
		}
	}
}
