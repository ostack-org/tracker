// Package httpx holds the JSON plumbing shared by every context's handlers.
package httpx

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"app/platform/apperr"
)

// Func is a handler that returns its error instead of writing it.
type Func func(http.ResponseWriter, *http.Request) error

func (h Func) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := h(w, r); err != nil {
		WriteErr(w, r, err)
	}
}

// Read decodes a JSON body of at most 1 MiB, rejecting unknown fields.
func Read(w http.ResponseWriter, r *http.Request, v any) error {
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	d.DisallowUnknownFields()
	if d.Decode(v) != nil {
		return apperr.InvalidError("invalid JSON body")
	}
	return nil
}

func Write(w http.ResponseWriter, code int, v any) error {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v) // the client is gone; nothing left to report
	return nil
}

// NoContent writes 204.
func NoContent(w http.ResponseWriter) error {
	w.WriteHeader(http.StatusNoContent)
	return nil
}

// WriteErr maps application errors to status codes. Anything unknown is
// logged and reported as a bare 500.
func WriteErr(w http.ResponseWriter, r *http.Request, err error) {
	code, msg := http.StatusInternalServerError, "internal error"
	var invalid apperr.InvalidError
	var conflict apperr.ConflictError
	switch {
	case errors.As(err, &invalid):
		code, msg = http.StatusBadRequest, invalid.Error()
	case errors.As(err, &conflict):
		code, msg = http.StatusConflict, conflict.Error()
	case errors.Is(err, apperr.ErrUnauthorized):
		code, msg = http.StatusUnauthorized, err.Error()
	case errors.Is(err, apperr.ErrForbidden):
		code, msg = http.StatusForbidden, err.Error()
	case errors.Is(err, apperr.ErrNotFound):
		code, msg = http.StatusNotFound, err.Error()
	case errors.Is(err, apperr.ErrConflict):
		code, msg = http.StatusConflict, err.Error()
	default:
		slog.ErrorContext(r.Context(), "request failed", "method", r.Method, "path", r.URL.Path, "err", err)
	}
	_ = Write(w, code, map[string]string{"error": msg})
}
