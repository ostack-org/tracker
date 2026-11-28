// Package apperr holds the errors every context may return. The HTTP layer
// turns them into status codes.
package apperr

import "errors"

var (
	ErrUnauthorized = errors.New("invalid or expired credentials")
	ErrForbidden    = errors.New("not allowed")
	ErrNotFound     = errors.New("not found")
	ErrConflict     = errors.New("already exists")
	ErrInUse        = errors.New("still in use")
)

// InvalidError is a validation message safe to show to the caller.
type InvalidError string

func (e InvalidError) Error() string { return string(e) }

// ConflictError is a conflict message safe to show to the caller.
type ConflictError string

func (e ConflictError) Error() string   { return string(e) }
func (e ConflictError) Is(t error) bool { return t == ErrConflict }

// ForbiddenError is a refusal message safe to show to the caller.
type ForbiddenError string

func (e ForbiddenError) Error() string   { return string(e) }
func (e ForbiddenError) Is(t error) bool { return t == ErrForbidden }
