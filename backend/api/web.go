package api

import (
	"net/http"
	"os"

	"app/interfaces/http/web"
)

// WithWeb serves the web app in dir beside the API, on the same origin: the
// API keeps /v1/ and the health checks, and the app has every other path.
func WithWeb(apiHandler http.Handler, dir string) (http.Handler, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, err
	}
	site, err := web.New(root.FS())
	if err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	mux.Handle("/v1/", apiHandler)
	mux.Handle("/healthz", apiHandler)
	mux.Handle("/readyz", apiHandler)
	mux.Handle("/", site)
	return mux, nil
}
