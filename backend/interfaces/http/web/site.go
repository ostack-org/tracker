// Package web serves the web app's files: index.html at the root, public/ at
// the top level, src/ (the modules and styles) under /src/, vendor/ (ostack core
// and ui) under /vendor/, and index.html for
// any other path without an extension, so the app's own router takes it.
//
// Nothing is built or cached ahead: each file is read when asked for, so an
// edit shows on reload. A content hash is its ETag and Cache-Control asks the
// browser to revalidate, so after a deploy no module is stale and an unchanged
// one costs a 304. HTML carries a strict Content-Security-Policy that admits
// the page's import map by its hash and no other inline script or style.
package web

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"time"
)

// Site is the web app.
type Site struct {
	files fs.FS
}

// New serves the app in files, which must hold index.html.
func New(files fs.FS) (*Site, error) {
	if _, err := fs.Stat(files, "index.html"); err != nil {
		return nil, errors.New("web: the app's directory has no index.html")
	}
	return &Site{files: files}, nil
}

var types = map[string]string{
	".html":  "text/html; charset=utf-8",
	".js":    "text/javascript; charset=utf-8",
	".mjs":   "text/javascript; charset=utf-8",
	".css":   "text/css; charset=utf-8",
	".json":  "application/json",
	".svg":   "image/svg+xml",
	".png":   "image/png",
	".ico":   "image/x-icon",
	".woff2": "font/woff2",
	".txt":   "text/plain; charset=utf-8",
}

// file maps a URL path to a file name in the app's directory, or "" when the
// path names nothing that may be served.
func file(urlPath string) (name string, fallback bool) {
	p := path.Clean("/" + urlPath)
	for _, part := range strings.Split(p, "/") {
		if strings.HasPrefix(part, ".") {
			return "", false
		}
	}
	switch {
	case p == "/" || p == "/index.html":
		return "index.html", false
	case strings.HasPrefix(p, "/src/"), strings.HasPrefix(p, "/vendor/"):
		if strings.HasSuffix(p, ".test.js") {
			return "", false
		}
		return p[1:], false
	}
	return "public" + p, path.Ext(p) == ""
}

func (s *Site) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	name, fallback := file(r.URL.Path)
	body, err := s.read(name)
	if errors.Is(err, fs.ErrNotExist) && fallback {
		name = "index.html"
		body, err = s.read(name)
	}
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			http.NotFound(w, r)
			return
		}
		http.Error(w, "could not read the file", http.StatusInternalServerError)
		return
	}

	h := w.Header()
	ext := path.Ext(name)
	kind, ok := types[ext]
	if !ok {
		kind = "application/octet-stream"
	}
	sum := sha256.Sum256(body)
	h.Set("Content-Type", kind)
	h.Set("ETag", `"`+hex.EncodeToString(sum[:16])+`"`)
	h.Set("Cache-Control", "no-cache")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "same-origin")
	if ext == ".html" {
		h.Set("Content-Security-Policy", policy(body))
	}
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(body))
}

func (s *Site) read(name string) ([]byte, error) {
	if name == "" {
		return nil, fs.ErrNotExist
	}
	info, err := fs.Stat(s.files, name)
	if err != nil {
		return nil, err
	}
	if info.IsDir() {
		return nil, fs.ErrNotExist
	}
	return fs.ReadFile(s.files, name)
}

// policy is the Content-Security-Policy for a page: scripts from the app's own
// origin and the page's import maps, by their hashes.
func policy(page []byte) string {
	scripts := "'self'"
	for _, m := range importMaps(page) {
		sum := sha256.Sum256(m)
		scripts += " 'sha256-" + base64.StdEncoding.EncodeToString(sum[:]) + "'"
	}
	return strings.Join([]string{
		"default-src 'self'",
		"script-src " + scripts,
		"style-src 'self'",
		"img-src 'self' data: blob:",
		"font-src 'self'",
		"connect-src 'self'",
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'",
	}, "; ")
}

// importMaps returns the text of each <script type="importmap"> in a page.
func importMaps(page []byte) [][]byte {
	const open, end = `<script type="importmap">`, `</script>`
	var maps [][]byte
	for {
		i := bytes.Index(page, []byte(open))
		if i < 0 {
			return maps
		}
		page = page[i+len(open):]
		j := bytes.Index(page, []byte(end))
		if j < 0 {
			return maps
		}
		maps = append(maps, page[:j])
		page = page[j+len(end):]
	}
}
