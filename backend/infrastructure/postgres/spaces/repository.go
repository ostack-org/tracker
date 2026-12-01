package spaces

import (
	"context"
	"strings"

	"github.com/google/uuid"

	spaces "app/domain/spaces"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
)

// Repository implements spaces.Repository inside a tenant transaction. Other
// contexts use it, in their own transactions, to authorize work in a space.
type Repository struct{ q *store.Queries }

func NewRepository(q *store.Queries) Repository { return Repository{q} }

func record(r store.GetSpaceRow) spaces.Record {
	return spaces.Record{ID: r.ID, Key: r.Key, Name: r.Name, Description: r.Description, Type: r.SpaceType, Access: r.Access,
		ArchivedAt: r.ArchivedAt, CreatedAt: r.CreatedAt, Documents: r.DocumentsTab, LeadUserID: r.LeadUserID,
		LeadName: r.LeadName, Visible: r.Visible, RoleLevel: r.RoleLevel}
}

func (r Repository) Find(ctx context.Context, key string) (spaces.Record, error) {
	row, err := r.q.GetSpace(ctx, key)
	if err != nil {
		return spaces.Record{}, db.NotFound(err)
	}
	return record(row), nil
}

func (r Repository) List(ctx context.Context, archived bool) ([]spaces.Record, error) {
	rows, err := r.q.ListSpaces(ctx, archived)
	var out []spaces.Record
	for _, row := range rows {
		out = append(out, record(store.GetSpaceRow(row)))
	}
	return out, err
}

func (r Repository) Create(ctx context.Context, in spaces.NewSpace) (uuid.UUID, error) {
	return r.q.CreateSpace(ctx, store.CreateSpaceParams{Key: in.Key, Slug: strings.ToLower(in.Key), Name: in.Name,
		Description: in.Description, SpaceType: in.Type, Access: in.Access, LeadUserID: in.LeadUserID})
}

func (r Repository) Update(ctx context.Context, space uuid.UUID, c spaces.Changes) error {
	return r.q.UpdateSpace(ctx, store.UpdateSpaceParams{ID: space, Name: c.Name, Description: c.Description,
		Access: c.Access, LeadUserID: c.LeadUserID, Key: c.Key})
}

func (r Repository) SetArchived(ctx context.Context, space uuid.UUID, archived bool) error {
	return r.q.SetSpaceArchived(ctx, store.SetSpaceArchivedParams{ID: space, Archived: archived})
}

func (r Repository) AliasIssues(ctx context.Context, space uuid.UUID, oldKey string) error {
	return r.q.AliasSpaceIssues(ctx, store.AliasSpaceIssuesParams{OldKey: oldKey, SpaceID: space})
}

func (r Repository) Role(ctx context.Context, space uuid.UUID, name string) (uuid.UUID, error) {
	id, err := r.q.GetRoleByName(ctx, store.GetRoleByNameParams{Name: name, SpaceID: &space})
	return id, db.NotFound(err)
}

func (r Repository) Members(ctx context.Context, space uuid.UUID) ([]spaces.Member, error) {
	rows, err := r.q.ListSpaceMembers(ctx, space)
	var out []spaces.Member
	for _, a := range rows {
		m := spaces.Member{ID: a.ID, Role: a.Role, IsLead: a.IsSpaceLead, User: spaces.PersonOf(a.UserID, a.UserName)}
		if a.GroupID != nil {
			m.Group = &spaces.Group{ID: *a.GroupID}
			if a.GroupName != nil {
				m.Group.Name = *a.GroupName
			}
		}
		out = append(out, m)
	}
	return out, err
}

func (r Repository) AddMember(ctx context.Context, space, role uuid.UUID, user, group *uuid.UUID) (uuid.UUID, error) {
	return r.q.AddSpaceMember(ctx, store.AddSpaceMemberParams{SpaceID: space, RoleID: role, UserID: user, GroupID: group})
}

func (r Repository) SetMemberRole(ctx context.Context, space, member, role uuid.UUID) (bool, error) {
	n, err := r.q.SetSpaceMemberRole(ctx, store.SetSpaceMemberRoleParams{ID: member, SpaceID: space, RoleID: role})
	return n > 0, err
}

func (r Repository) RemoveUser(ctx context.Context, space, user uuid.UUID) (bool, error) {
	n, err := r.q.RemoveSpaceUser(ctx, store.RemoveSpaceUserParams{SpaceID: space, UserID: &user})
	return n > 0, err
}

func (r Repository) RemoveMember(ctx context.Context, space, member uuid.UUID) (bool, error) {
	n, err := r.q.RemoveSpaceMember(ctx, store.RemoveSpaceMemberParams{ID: member, SpaceID: space})
	return n > 0, err
}

func (r Repository) Groups(ctx context.Context) ([]spaces.Group, error) {
	rows, err := r.q.ListGroups(ctx)
	var out []spaces.Group
	for _, g := range rows {
		out = append(out, spaces.Group{ID: g.ID, Name: g.Name, Members: &g.Members})
	}
	return out, err
}

func (r Repository) CreateGroup(ctx context.Context, name string) (uuid.UUID, error) {
	return r.q.CreateGroup(ctx, name)
}

func (r Repository) GroupExists(ctx context.Context, group uuid.UUID) (bool, error) {
	return r.q.GroupExists(ctx, group)
}

func (r Repository) AddGroupMember(ctx context.Context, group, user uuid.UUID) error {
	return r.q.AddGroupMember(ctx, store.AddGroupMemberParams{GroupID: group, UserID: user})
}

func (r Repository) RemoveGroupMember(ctx context.Context, group, user uuid.UUID) (bool, error) {
	n, err := r.q.RemoveGroupMember(ctx, store.RemoveGroupMemberParams{GroupID: group, UserID: user})
	return n > 0, err
}
