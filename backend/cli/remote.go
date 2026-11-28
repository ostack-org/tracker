package cli

import (
	"bytes"
	"io"
	"net/http"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// RemoteHandler serves the MCP server over Streamable HTTP, for hosted agents
// that cannot run `tm mcp` locally. Mount it on a route with an {org} path
// value; the optional "space" query parameter sets the default space.
//
// It is stateless: every request builds a server for its own bearer token,
// so no session outlives or outranks the credentials that made it. The tools
// call api, the API's own handler, in-process with that token, so they can do
// exactly what the token allows and nothing more.
func RemoteHandler(api http.Handler) http.Handler {
	return mcp.NewStreamableHTTPHandler(func(r *http.Request) *mcp.Server {
		token, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		cl := &Client{base: "http://in-process", org: r.PathValue("org"), token: token,
			http: &http.Client{Transport: handlerTransport{api}}}
		return newServer(cl, r.URL.Query().Get("space"), agentFromUserAgent(r.Header.Get("User-Agent")))
	}, &mcp.StreamableHTTPOptions{Stateless: true, JSONResponse: true})
}

// handlerTransport answers requests by calling a handler, without a network.
type handlerTransport struct{ h http.Handler }

func (t handlerTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	w := &bufferedResponse{header: http.Header{}, status: http.StatusOK}
	t.h.ServeHTTP(w, req)
	return &http.Response{
		StatusCode: w.status, Status: http.StatusText(w.status), Header: w.header,
		Body: io.NopCloser(&w.body), ContentLength: int64(w.body.Len()),
		Proto: "HTTP/1.1", ProtoMajor: 1, ProtoMinor: 1, Request: req,
	}, nil
}

type bufferedResponse struct {
	header http.Header
	body   bytes.Buffer
	status int
	wrote  bool
}

func (w *bufferedResponse) Header() http.Header { return w.header }

func (w *bufferedResponse) WriteHeader(status int) {
	if !w.wrote {
		w.status, w.wrote = status, true
	}
}

func (w *bufferedResponse) Write(b []byte) (int, error) {
	w.WriteHeader(http.StatusOK)
	return w.body.Write(b)
}
