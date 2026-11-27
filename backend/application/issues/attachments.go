package issues

import (
	"context"
	"errors"
	"fmt"
	"io"

	"github.com/google/uuid"

	identity "app/domain/identity"
	domain "app/domain/issues"
	spaces "app/domain/spaces"
	"app/shared/apperr"
)

func (s *Service) Attachments(ctx context.Context, m identity.Member, key string) ([]domain.Attachment, error) {
	out := []domain.Attachment{}
	err := s.onIssue(ctx, m, key, spaces.View, false, func(repo domain.Repository, _ spaces.Finder, r domain.Record, _ spaces.Access) error {
		files, err := repo.Attachments(ctx, r.ID)
		out = append(out, files...)
		return err
	})
	return out, err
}

// Attach stores a file on an issue. The space is checked before the upload is
// read, so outsiders cannot fill the disk.
func (s *Service) Attach(ctx context.Context, m identity.Member, key, filename, mime string, body io.Reader) (domain.Attachment, error) {
	var out domain.Attachment
	if !s.files.Configured() {
		return out, apperr.ConflictError("attachments are not configured on this server")
	}
	name, err := domain.CleanFilename(filename)
	if err != nil {
		return out, err
	}
	err = s.onIssue(ctx, m, key, spaces.Edit, true, func(domain.Repository, spaces.Finder, domain.Record, spaces.Access) error { return nil })
	if err != nil {
		return out, err
	}
	path, size, sum, err := s.files.Put(body, domain.MaxAttachment)
	if errors.Is(err, domain.ErrFileTooLarge) {
		return out, apperr.InvalidError(fmt.Sprintf("files are limited to %d MiB", domain.MaxAttachment>>20))
	}
	if err != nil {
		return out, err
	}
	err = s.onIssue(ctx, m, key, spaces.Edit, true, func(repo domain.Repository, _ spaces.Finder, r domain.Record, a spaces.Access) error {
		stored, err := repo.CreateAttachment(ctx, domain.NewAttachment{IssueID: r.ID, Filename: name, MimeType: domain.Blank(mime),
			Path: path, Size: size, SHA256: sum})
		if err != nil {
			return err
		}
		out = stored
		out.Author = &spaces.Person{ID: m.UserID}
		return publish(ctx, repo, a, r, "attachment.created", map[string]any{"attachment": out.ID, "filename": name})
	})
	return out, err
}

// OpenAttachment returns the file's metadata and contents. The caller closes it.
func (s *Service) OpenAttachment(ctx context.Context, m identity.Member, id uuid.UUID) (domain.Attachment, io.ReadCloser, error) {
	var a domain.StoredAttachment
	err := s.tx(ctx, m, func(repo domain.Repository, _ spaces.Finder) (err error) {
		a, err = repo.Attachment(ctx, id)
		return err
	})
	if err != nil {
		return a.Attachment, nil, err
	}
	if a.Path == nil || !s.files.Configured() {
		return a.Attachment, nil, apperr.ErrNotFound
	}
	f, err := s.files.Open(*a.Path)
	if err != nil {
		return a.Attachment, nil, apperr.ErrNotFound
	}
	return a.Attachment, f, nil
}

// DeleteAttachment removes the record. The blob stays, since other
// attachments may share it.
func (s *Service) DeleteAttachment(ctx context.Context, m identity.Member, id uuid.UUID) error {
	return s.tx(ctx, m, func(repo domain.Repository, sp spaces.Finder) error {
		at, err := repo.Attachment(ctx, id)
		if err != nil {
			return err
		}
		r, err := repo.Record(ctx, at.IssueID)
		if err != nil {
			return err
		}
		a, err := spaces.Check(ctx, sp, m, r.SpaceKey, spaces.Edit, true)
		if err != nil {
			return err
		}
		if !at.ChangeableBy(m.UserID, a.Level) {
			return apperr.ErrForbidden
		}
		if err := repo.DeleteAttachment(ctx, id); err != nil {
			return err
		}
		return publish(ctx, repo, a, r, "attachment.deleted", map[string]any{"attachment": id})
	})
}
