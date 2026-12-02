package api_test

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"app/api"
)

func TestWithWeb(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("<html>app</html>"), 0o644); err != nil {
		t.Fatal(err)
	}
	apiHandler := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusTeapot) })
	h, err := api.WithWeb(apiHandler, dir)
	if err != nil {
		t.Fatal(err)
	}
	for path, want := range map[string]int{
		"/v1/setup":        http.StatusTeapot,
		"/healthz":         http.StatusTeapot,
		"/readyz":          http.StatusTeapot,
		"/":                http.StatusOK,
		"/acme/spaces/PAY": http.StatusOK,
	} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		if w.Code != want {
			t.Errorf("%s: status %d, want %d", path, w.Code, want)
		}
	}
	if _, err := api.WithWeb(apiHandler, t.TempDir()); err == nil {
		t.Error("a directory without index.html was accepted")
	}
}
