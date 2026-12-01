package spaces

import (
	"context"

	"github.com/google/uuid"
)

// Repository stores spaces, their members and groups for the current tenant.
type Repository interface {
	Finder
	List(ctx context.Context, archived bool) ([]Record, error)
	Create(context.Context, NewSpace) (uuid.UUID, error)
	Update(ctx context.Context, space uuid.UUID, changes Changes) error
	SetArchived(ctx context.Context, space uuid.UUID, archived bool) error
	// AliasIssues keeps a space's work item keys resolving after its key changes.
	AliasIssues(ctx context.Context, space uuid.UUID, oldKey string) error

	// Role is the id of the named role in a space, or apperr.ErrNotFound.
	Role(ctx context.Context, space uuid.UUID, name string) (uuid.UUID, error)
	Members(ctx context.Context, space uuid.UUID) ([]Member, error)
	// AddMember is apperr.ErrConflict when the user or group already holds a role.
	AddMember(ctx context.Context, space, role uuid.UUID, user, group *uuid.UUID) (uuid.UUID, error)
	// SetMemberRole reports whether the space had that member.
	SetMemberRole(ctx context.Context, space, member, role uuid.UUID) (bool, error)
	// RemoveUser takes away the user's own role, not one held through a group,
	// and reports whether there was one.
	RemoveUser(ctx context.Context, space, user uuid.UUID) (bool, error)
	// RemoveMember reports whether the space had that member.
	RemoveMember(ctx context.Context, space, member uuid.UUID) (bool, error)

	Groups(context.Context) ([]Group, error)
	CreateGroup(ctx context.Context, name string) (uuid.UUID, error)
	GroupExists(ctx context.Context, group uuid.UUID) (bool, error)
	AddGroupMember(ctx context.Context, group, user uuid.UUID) error
	RemoveGroupMember(ctx context.Context, group, user uuid.UUID) (bool, error)
}
