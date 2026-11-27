package postgres

import (
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"app/shared/apperr"
)

// MapError maps database errors to the errors callers may see.
func MapError(err error) error {
	var pg *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return apperr.ErrNotFound
	case errors.As(err, &pg) && pg.Code == "23505":
		return apperr.ErrConflict
	case errors.As(err, &pg) && pg.Code == "23503":
		return apperr.InvalidError("a referenced user, group or item does not exist")
	case errors.As(err, &pg) && pg.Code == "42501":
		return apperr.ErrForbidden
	}
	return err
}

// NotFound turns "no rows" into apperr.ErrNotFound and leaves other errors as
// they are, for callers that handle a missing row themselves.
func NotFound(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.ErrNotFound
	}
	return err
}
