// Package apperr holds the errors every context may return, and how database
// errors map onto them. The HTTP layer turns them into status codes.
package apperr

import (
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var (
	ErrUnauthorized = errors.New("invalid or expired credentials")
	ErrForbidden    = errors.New("not allowed")
	ErrNotFound     = errors.New("not found")
	ErrConflict     = errors.New("already exists")
)

// InvalidError is a validation message safe to show to the caller.
type InvalidError string

func (e InvalidError) Error() string { return string(e) }

// ConflictError is a conflict message safe to show to the caller.
type ConflictError string

func (e ConflictError) Error() string   { return string(e) }
func (e ConflictError) Is(t error) bool { return t == ErrConflict }

// DBErr maps database errors to the errors callers may see.
func DBErr(err error) error {
	var pg *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return ErrNotFound
	case errors.As(err, &pg) && pg.Code == "23505":
		return ErrConflict
	case errors.As(err, &pg) && pg.Code == "23503":
		return InvalidError("a referenced user, group or item does not exist")
	case errors.As(err, &pg) && pg.Code == "42501":
		return ErrForbidden
	}
	return err
}
