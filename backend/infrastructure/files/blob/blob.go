// Package blob stores file contents by their SHA-256, so identical uploads
// share one copy.
package blob

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
)

// ErrTooLarge means the upload passed the size limit.
var ErrTooLarge = errors.New("file too large")

var pathRE = regexp.MustCompile(`^[0-9a-f]{2}/[0-9a-f]{64}$`)

// Dir keeps blobs on the local filesystem.
type Dir string

// Put copies at most limit bytes from r. It returns the blob's path, size and digest.
func (d Dir) Put(r io.Reader, limit int64) (path string, size int64, sum []byte, err error) {
	if err := os.MkdirAll(string(d), 0o750); err != nil {
		return "", 0, nil, err
	}
	tmp, err := os.CreateTemp(string(d), ".upload-*")
	if err != nil {
		return "", 0, nil, err
	}
	defer os.Remove(tmp.Name())
	defer tmp.Close()
	h := sha256.New()
	size, err = io.Copy(io.MultiWriter(tmp, h), io.LimitReader(r, limit+1))
	if err != nil {
		return "", 0, nil, err
	}
	if size > limit {
		return "", 0, nil, ErrTooLarge
	}
	if err := tmp.Close(); err != nil {
		return "", 0, nil, err
	}
	sum = h.Sum(nil)
	hexed := hex.EncodeToString(sum)
	path = hexed[:2] + "/" + hexed
	full := filepath.Join(string(d), filepath.FromSlash(path))
	if err := os.MkdirAll(filepath.Dir(full), 0o750); err != nil {
		return "", 0, nil, err
	}
	if err := os.Rename(tmp.Name(), full); err != nil {
		return "", 0, nil, err
	}
	return path, size, sum, nil
}

// Open reads a blob stored by Put.
func (d Dir) Open(path string) (*os.File, error) {
	if !pathRE.MatchString(path) {
		return nil, fmt.Errorf("bad blob path %q", path)
	}
	return os.Open(filepath.Join(string(d), filepath.FromSlash(path)))
}
