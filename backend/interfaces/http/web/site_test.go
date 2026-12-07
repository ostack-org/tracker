package web

import (
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

const importMap = `{ "imports": { "@/": "/src/" } }`

var app = fstest.MapFS{
	"index.html":           {Data: []byte(`<html><script type="importmap">` + importMap + `</script></html>`)},
	"public/favicon.svg":   {Data: []byte("<svg/>")},
	"src/app/main.js":      {Data: []byte("export {};")},
	"vendor/ui/index.js":   {Data: []byte("export {};")},
	"src/app/main.test.js": {Data: []byte("test")},
	"public/.secret":       {Data: []byte("no")},
	"jsconfig.json":        {Data: []byte("{}")},
}

func serve(t *testing.T, method, target string, header ...string) *httptest.ResponseRecorder {
	t.Helper()
	site, err := New(app)
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(method, target, nil)
	for i := 0; i+1 < len(header); i += 2 {
		r.Header.Set(header[i], header[i+1])
	}
	w := httptest.NewRecorder()
	site.ServeHTTP(w, r)
	return w
}

func TestFiles(t *testing.T) {
	for _, c := range []struct {
		path, kind string
		status     int
		body       string
	}{
		{"/", "text/html; charset=utf-8", 200, "<html>"},
		{"/src/app/main.js", "text/javascript; charset=utf-8", 200, "export {};"},
		{"/vendor/ui/index.js", "text/javascript; charset=utf-8", 200, "export {};"},
		{"/vendor/ui/nope.js", "", 404, ""},
		{"/favicon.svg", "image/svg+xml", 200, "<svg/>"},
		{"/acme/spaces/PAY", "text/html; charset=utf-8", 200, "<html>"},
		{"/acme/missing.js", "", 404, ""},
		{"/src/app/nope.js", "", 404, ""},
		{"/src/app/main.test.js", "", 404, ""},
		{"/.secret", "", 404, ""},
		{"/jsconfig.json", "", 404, ""},
		{"/src/../jsconfig.json", "", 404, ""},
		{"/src/app", "", 404, ""},
	} {
		w := serve(t, http.MethodGet, c.path)
		if w.Code != c.status {
			t.Errorf("%s: status %d, want %d", c.path, w.Code, c.status)
			continue
		}
		if c.status != 200 {
			continue
		}
		if got := w.Header().Get("Content-Type"); got != c.kind {
			t.Errorf("%s: type %q, want %q", c.path, got, c.kind)
		}
		if !strings.HasPrefix(w.Body.String(), c.body) {
			t.Errorf("%s: body %q", c.path, w.Body.String())
		}
		if w.Header().Get("X-Content-Type-Options") != "nosniff" || w.Header().Get("Cache-Control") != "no-cache" {
			t.Errorf("%s: headers %v", c.path, w.Header())
		}
	}
}

func TestRevalidation(t *testing.T) {
	first := serve(t, http.MethodGet, "/src/app/main.js")
	tag := first.Header().Get("ETag")
	if tag == "" {
		t.Fatal("no ETag")
	}
	again := serve(t, http.MethodGet, "/src/app/main.js", "If-None-Match", tag)
	if again.Code != http.StatusNotModified {
		t.Errorf("status %d, want 304", again.Code)
	}
}

func TestPolicy(t *testing.T) {
	sum := sha256.Sum256([]byte(importMap))
	hash := "'sha256-" + base64.StdEncoding.EncodeToString(sum[:]) + "'"
	csp := serve(t, http.MethodGet, "/").Header().Get("Content-Security-Policy")
	for _, want := range []string{"script-src 'self' " + hash, "style-src 'self';", "frame-ancestors 'none'"} {
		if !strings.Contains(csp, want) {
			t.Errorf("policy %q lacks %q", csp, want)
		}
	}
	if serve(t, http.MethodGet, "/src/app/main.js").Header().Get("Content-Security-Policy") != "" {
		t.Error("a module carries a page's policy")
	}
}

func TestMethods(t *testing.T) {
	if w := serve(t, http.MethodPost, "/"); w.Code != http.StatusMethodNotAllowed {
		t.Errorf("POST: status %d", w.Code)
	}
	if w := serve(t, http.MethodHead, "/src/app/main.js"); w.Code != 200 || w.Body.Len() != 0 {
		t.Errorf("HEAD: status %d, %d bytes", w.Code, w.Body.Len())
	}
}

func TestNeedsIndex(t *testing.T) {
	if _, err := New(fstest.MapFS{}); err == nil {
		t.Error("an app without index.html was accepted")
	}
}
