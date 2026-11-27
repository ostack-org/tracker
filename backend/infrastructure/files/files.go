// Package files keeps attachment contents on the local filesystem.
package files

import (
	"errors"
	"io"

	domain "app/domain/issues"
	"app/infrastructure/files/blob"
)

type store struct{ dir blob.Dir }

// New stores attachments under dir. An empty dir disables them.
func New(dir blob.Dir) domain.Files { return store{dir} }

func (s store) Configured() bool { return s.dir != "" }

func (s store) Put(r io.Reader, limit int64) (string, int64, []byte, error) {
	path, size, sum, err := s.dir.Put(r, limit)
	if errors.Is(err, blob.ErrTooLarge) {
		err = domain.ErrFileTooLarge
	}
	return path, size, sum, err
}

func (s store) Open(path string) (io.ReadCloser, error) {
	f, err := s.dir.Open(path)
	if err != nil {
		return nil, err
	}
	return f, nil
}
