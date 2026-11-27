package issues

import (
	"context"

	"github.com/google/uuid"

	domain "app/domain/issues"
	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
)

func (r repository) LinkTypes(ctx context.Context) ([]domain.LinkType, error) {
	rows, err := r.q.ListLinkTypes(ctx)
	var out []domain.LinkType
	for _, t := range rows {
		out = append(out, domain.LinkType{ID: t.ID, Name: t.Name, Outward: t.Outward, Inward: t.Inward})
	}
	return out, err
}

func (r repository) ResolveLinkType(ctx context.Context, ref string) (domain.LinkType, error) {
	t, err := r.q.ResolveLinkType(ctx, ref)
	return domain.LinkType{ID: t.ID, Name: t.Name, Outward: t.Outward, Inward: t.Inward}, db.MapError(err)
}

func (r repository) Links(ctx context.Context, issue uuid.UUID) (domain.Links, error) {
	out := domain.Links{Links: []domain.Link{}, Remote: []domain.RemoteLink{}}
	rows, err := r.q.ListLinks(ctx, issue)
	if err != nil {
		return out, err
	}
	for _, l := range rows {
		out.Links = append(out.Links, domain.Link{ID: l.ID, Type: l.TypeName, Phrase: l.Phrase, Key: l.Key, Title: l.Title,
			Status: l.StatusName, StatusCategory: l.StatusCategory})
	}
	remote, err := r.q.ListRemoteLinks(ctx, issue)
	for _, l := range remote {
		out.Remote = append(out.Remote, domain.RemoteLink{ID: l.ID, GlobalID: l.GlobalID, Title: l.Title, URL: l.Url, Relationship: l.Relationship})
	}
	return out, err
}

func (r repository) LinkEnds(ctx context.Context, link uuid.UUID) (uuid.UUID, uuid.UUID, error) {
	l, err := r.q.GetLink(ctx, link)
	return l.SourceIssueID, l.DestinationIssueID, db.MapError(err)
}

func (r repository) CreateLink(ctx context.Context, source, destination, linkType uuid.UUID) error {
	_, err := r.q.CreateLink(ctx, store.CreateLinkParams{SourceIssueID: source, DestinationIssueID: destination, LinkTypeID: linkType})
	return err
}

func (r repository) DeleteLink(ctx context.Context, link uuid.UUID) error {
	_, err := r.q.DeleteLink(ctx, link)
	return err
}

func (r repository) CreateRemoteLink(ctx context.Context, issue uuid.UUID, l domain.RemoteLinkInput) error {
	_, err := r.q.CreateRemoteLink(ctx, store.CreateRemoteLinkParams{IssueID: issue, GlobalID: l.GlobalID,
		Title: l.Title, Url: l.URL, Relationship: l.Relationship})
	return err
}

func (r repository) DeleteRemoteLink(ctx context.Context, issue, link uuid.UUID) (bool, error) {
	n, err := r.q.DeleteRemoteLink(ctx, store.DeleteRemoteLinkParams{ID: link, IssueID: issue})
	return n > 0, err
}

func (r repository) Comments(ctx context.Context, issue uuid.UUID, limit, offset int32) ([]domain.Comment, error) {
	rows, err := r.q.ListComments(ctx, store.ListCommentsParams{IssueID: issue, Lim: limit, Off: offset})
	var out []domain.Comment
	for _, c := range rows {
		var v *domain.Visibility
		switch {
		case c.RoleName != nil:
			v = &domain.Visibility{Type: "role", Value: *c.RoleName}
		case c.GroupName != nil:
			v = &domain.Visibility{Type: "group", Value: *c.GroupName}
		}
		out = append(out, domain.Comment{ID: c.ID, ParentID: c.ParentID, Author: spaces.PersonOf(c.AuthorID, c.AuthorName),
			Body: c.BodyMd, Visibility: v, CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt})
	}
	return out, err
}

func (r repository) Comment(ctx context.Context, id uuid.UUID) (domain.Authored, error) {
	c, err := r.q.GetComment(ctx, id)
	return domain.Authored{IssueID: c.IssueID, AuthorID: c.AuthorID}, db.MapError(err)
}

func (r repository) Role(ctx context.Context, space uuid.UUID, name string) (uuid.UUID, error) {
	id, err := r.q.GetRoleByName(ctx, store.GetRoleByNameParams{Name: name, SpaceID: &space})
	return id, db.MapError(err)
}

func (r repository) Group(ctx context.Context, ref string) (uuid.UUID, error) {
	id, err := r.q.ResolveGroup(ctx, ref)
	return id, db.MapError(err)
}

func (r repository) CanRestrict(ctx context.Context, issue uuid.UUID, role, group *uuid.UUID) (bool, error) {
	return r.q.CanRestrictComment(ctx, store.CanRestrictCommentParams{RoleID: role, GroupID: group, IssueID: issue})
}

func (r repository) CreateComment(ctx context.Context, c domain.NewComment) (uuid.UUID, error) {
	return r.q.CreateComment(ctx, store.CreateCommentParams{IssueID: c.IssueID, ParentID: c.ParentID, BodyMd: c.Body,
		VisibleToRoleID: c.VisibleToRoleID, VisibleToGroupID: c.VisibleToGroupID})
}

func (r repository) UpdateComment(ctx context.Context, id uuid.UUID, body string) error {
	_, err := r.q.UpdateComment(ctx, store.UpdateCommentParams{ID: id, BodyMd: body})
	return err
}

func (r repository) DeleteComment(ctx context.Context, id uuid.UUID) error {
	_, err := r.q.DeleteComment(ctx, id)
	return err
}

func (r repository) Social(ctx context.Context, issue uuid.UUID) (domain.Social, error) {
	s, err := r.q.IssueSocial(ctx, issue)
	return domain.Social{Votes: s.Votes, Voted: s.Voted, Watchers: s.Watchers, Watching: s.Watching}, err
}

func (r repository) Vote(ctx context.Context, issue uuid.UUID, on bool) error {
	if on {
		return r.q.AddVote(ctx, issue)
	}
	return r.q.RemoveVote(ctx, issue)
}

func (r repository) Watch(ctx context.Context, issue, user uuid.UUID, on bool) error {
	if on {
		return r.q.AddWatch(ctx, store.AddWatchParams{IssueID: issue, UserID: user})
	}
	return r.q.RemoveWatch(ctx, store.RemoveWatchParams{IssueID: issue, UserID: user})
}

func (r repository) Watchers(ctx context.Context, issue uuid.UUID) ([]spaces.Person, error) {
	rows, err := r.q.ListWatchers(ctx, issue)
	var out []spaces.Person
	for _, u := range rows {
		out = append(out, spaces.Person{ID: u.ID, DisplayName: u.DisplayName})
	}
	return out, err
}

func (r repository) Attachments(ctx context.Context, issue uuid.UUID) ([]domain.Attachment, error) {
	rows, err := r.q.ListAttachments(ctx, issue)
	var out []domain.Attachment
	for _, a := range rows {
		out = append(out, domain.Attachment{ID: a.ID, Filename: a.Filename, MimeType: a.MimeType, Size: a.SizeBytes,
			Author: spaces.PersonOf(a.AuthorID, a.AuthorName), CreatedAt: a.CreatedAt})
	}
	return out, err
}

func (r repository) Attachment(ctx context.Context, id uuid.UUID) (domain.StoredAttachment, error) {
	a, err := r.q.GetAttachment(ctx, id)
	if err != nil {
		return domain.StoredAttachment{}, db.MapError(err)
	}
	return domain.StoredAttachment{
		Attachment: domain.Attachment{ID: a.ID, Filename: a.Filename, MimeType: a.MimeType, Size: a.SizeBytes},
		Authored:   domain.Authored{IssueID: a.IssueID, AuthorID: a.AuthorID},
		Path:       a.StoragePath,
	}, nil
}

func (r repository) CreateAttachment(ctx context.Context, a domain.NewAttachment) (domain.Attachment, error) {
	row, err := r.q.CreateAttachment(ctx, store.CreateAttachmentParams{IssueID: a.IssueID, Filename: a.Filename, MimeType: a.MimeType,
		StoragePath: &a.Path, SizeBytes: a.Size, Sha256: a.SHA256})
	return domain.Attachment{ID: row.ID, Filename: a.Filename, MimeType: a.MimeType, Size: a.Size, CreatedAt: row.CreatedAt}, err
}

func (r repository) DeleteAttachment(ctx context.Context, id uuid.UUID) error {
	_, err := r.q.DeleteAttachment(ctx, id)
	return err
}
