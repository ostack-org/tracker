package projects

import (
	"context"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	identity "app/domain/identity"
	"app/shared/apperr"
	"app/shared/patch"
)

var (
	ProjectStatuses    = []string{"backlog", "planned", "in_progress", "paused", "completed", "canceled"}
	InitiativeStatuses = []string{"planned", "active", "completed"}
	Healths            = []string{"on_track", "at_risk", "off_track"}
	Icons              = []string{"box", "rocket", "target", "flag", "zap", "layers", "compass", "star", "heart", "globe", "shield", "sparkles"}
	colorRE            = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
)

// ErrNameRequired is also what a nameless new project or initiative gets.
var ErrNameRequired = apperr.InvalidError("name must be 1-100 characters")

// CanWrite refuses guests and placeholders, who only read.
func CanWrite(m identity.Member) error {
	if m.Role == "guest" || m.Role == "placeholder" {
		return apperr.ErrForbidden
	}
	return nil
}

// People knows who belongs to the organization.
type People interface {
	IsMember(ctx context.Context, user uuid.UUID) (bool, error)
}

// ProjectFields are what can be written on a project.
type ProjectFields struct {
	Name        string
	Summary     *string
	Description *string
	Color       string
	Icon        string
	Status      string
	Priority    int16
	LeadID      *uuid.UUID
	StartDate   *time.Time
	TargetDate  *time.Time
}

// NewProjectFields is a project before any input: planned and led by its
// creator.
func NewProjectFields(creator uuid.UUID) ProjectFields {
	return ProjectFields{Color: "#3b7be0", Icon: "box", Status: "planned", LeadID: &creator}
}

type ProjectChanges struct {
	Name        patch.Opt[string]    `json:"name"`
	Summary     patch.Opt[string]    `json:"summary"`
	Description patch.Opt[string]    `json:"description"`
	Color       patch.Opt[string]    `json:"color"`
	Icon        patch.Opt[string]    `json:"icon"`
	Status      patch.Opt[string]    `json:"status"`
	Priority    patch.Opt[int16]     `json:"priority"`
	LeadID      patch.Opt[uuid.UUID] `json:"lead_id"`
	StartDate   patch.Opt[string]    `json:"start_date"`
	TargetDate  patch.Opt[string]    `json:"target_date"`
	Initiatives *[]string            `json:"initiatives"` // ids or names; the full list
	MemberIDs   *[]uuid.UUID         `json:"member_ids"`  // the full list
}

// Apply is the fields with the changes on top.
func (f ProjectFields) Apply(ctx context.Context, people People, in ProjectChanges) (ProjectFields, error) {
	var err error
	if f.Name, err = name(in.Name, f.Name); err != nil {
		return f, err
	}
	if f.Summary, err = text(in.Summary, f.Summary, "summary", 255); err != nil {
		return f, err
	}
	if f.Description, err = text(in.Description, f.Description, "description", 100000); err != nil {
		return f, err
	}
	if f.Color, f.Icon, err = style(in.Color, in.Icon, f.Color, f.Icon); err != nil {
		return f, err
	}
	if f.Status, err = pick(in.Status, f.Status, ProjectStatuses, "status"); err != nil {
		return f, err
	}
	if in.Priority.Set {
		switch {
		case in.Priority.Null:
			f.Priority = 0
		case in.Priority.V < 0 || in.Priority.V > 4:
			return f, apperr.InvalidError("priority must be 0 (none) to 4 (low)")
		default:
			f.Priority = in.Priority.V
		}
	}
	if f.LeadID, err = person(ctx, people, in.LeadID, f.LeadID); err != nil {
		return f, err
	}
	if f.StartDate, err = date(in.StartDate, "start_date", f.StartDate); err != nil {
		return f, err
	}
	if f.TargetDate, err = date(in.TargetDate, "target_date", f.TargetDate); err != nil {
		return f, err
	}
	if f.StartDate != nil && f.TargetDate != nil && f.TargetDate.Before(*f.StartDate) {
		return f, apperr.InvalidError("the target date can't be before the start date")
	}
	return f, nil
}

// CheckMember refuses people outside the organization.
func CheckMember(ctx context.Context, people People, user uuid.UUID) error {
	ok, err := people.IsMember(ctx, user)
	if err == nil && !ok {
		return apperr.InvalidError("that person isn't in this organization")
	}
	return err
}

// MilestoneFields are what can be written on a milestone.
type MilestoneFields struct {
	Name        string
	Description *string
	TargetDate  *time.Time
}

type MilestoneChanges struct {
	Name        patch.Opt[string] `json:"name"`
	Description patch.Opt[string] `json:"description"`
	TargetDate  patch.Opt[string] `json:"target_date"`
}

// Apply is the fields with the changes on top.
func (f MilestoneFields) Apply(in MilestoneChanges) (MilestoneFields, error) {
	var err error
	if f.Name, err = name(in.Name, f.Name); err != nil {
		return f, err
	}
	if f.Description, err = text(in.Description, f.Description, "description", 500); err != nil {
		return f, err
	}
	f.TargetDate, err = date(in.TargetDate, "target_date", f.TargetDate)
	return f, err
}

// InitiativeFields are what can be written on an initiative.
type InitiativeFields struct {
	Name        string
	Summary     *string
	Description *string
	Color       string
	Icon        string
	Status      string
	OwnerID     *uuid.UUID
	TargetDate  *time.Time
}

// NewInitiativeFields is an initiative before any input: planned and owned by
// its creator.
func NewInitiativeFields(creator uuid.UUID) InitiativeFields {
	return InitiativeFields{Color: "#8b5cf6", Icon: "target", Status: "planned", OwnerID: &creator}
}

type InitiativeChanges struct {
	Name        patch.Opt[string]    `json:"name"`
	Summary     patch.Opt[string]    `json:"summary"`
	Description patch.Opt[string]    `json:"description"`
	Color       patch.Opt[string]    `json:"color"`
	Icon        patch.Opt[string]    `json:"icon"`
	Status      patch.Opt[string]    `json:"status"`
	OwnerID     patch.Opt[uuid.UUID] `json:"owner_id"`
	TargetDate  patch.Opt[string]    `json:"target_date"`
	Projects    *[]string            `json:"projects"` // ids or names; the full list
}

// Apply is the fields with the changes on top.
func (f InitiativeFields) Apply(ctx context.Context, people People, in InitiativeChanges) (InitiativeFields, error) {
	var err error
	if f.Name, err = name(in.Name, f.Name); err != nil {
		return f, err
	}
	if f.Summary, err = text(in.Summary, f.Summary, "summary", 255); err != nil {
		return f, err
	}
	if f.Description, err = text(in.Description, f.Description, "description", 100000); err != nil {
		return f, err
	}
	if f.Color, f.Icon, err = style(in.Color, in.Icon, f.Color, f.Icon); err != nil {
		return f, err
	}
	if f.Status, err = pick(in.Status, f.Status, InitiativeStatuses, "status"); err != nil {
		return f, err
	}
	if f.OwnerID, err = person(ctx, people, in.OwnerID, f.OwnerID); err != nil {
		return f, err
	}
	f.TargetDate, err = date(in.TargetDate, "target_date", f.TargetDate)
	return f, err
}

type NewUpdate struct {
	Health string `json:"health"`
	Body   string `json:"body"`
}

// Prepare checks an update and trims its body.
func (u NewUpdate) Prepare() (NewUpdate, error) {
	if !slices.Contains(Healths, u.Health) {
		return u, apperr.InvalidError("health must be one of " + strings.Join(Healths, ", "))
	}
	if len(u.Body) > 100000 {
		return u, apperr.InvalidError("the update is too long")
	}
	u.Body = strings.TrimSpace(u.Body)
	return u, nil
}

func date(v patch.Opt[string], field string, cur *time.Time) (*time.Time, error) {
	if !v.Set {
		return cur, nil
	}
	if v.Null || v.V == "" {
		return nil, nil
	}
	t, err := time.Parse("2006-01-02", v.V)
	if err != nil {
		return nil, apperr.InvalidError(field + " must be YYYY-MM-DD")
	}
	return &t, nil
}

func text(v patch.Opt[string], cur *string, field string, max int) (*string, error) {
	if !v.Set {
		return cur, nil
	}
	t := strings.TrimSpace(v.V)
	if v.Null || t == "" {
		return nil, nil
	}
	if utf8.RuneCountInString(t) > max {
		return nil, apperr.InvalidError(field + " must be at most " + strconv.Itoa(max) + " characters")
	}
	return &t, nil
}

func name(v patch.Opt[string], cur string) (string, error) {
	if !v.Set {
		return cur, nil
	}
	t := strings.TrimSpace(v.V)
	if v.Null || t == "" || utf8.RuneCountInString(t) > 100 {
		return "", ErrNameRequired
	}
	return t, nil
}

func pick(v patch.Opt[string], cur string, allowed []string, field string) (string, error) {
	if !v.Set {
		return cur, nil
	}
	if v.Null || !slices.Contains(allowed, v.V) {
		return "", apperr.InvalidError(field + " must be one of " + strings.Join(allowed, ", "))
	}
	return v.V, nil
}

func person(ctx context.Context, people People, v patch.Opt[uuid.UUID], cur *uuid.UUID) (*uuid.UUID, error) {
	if !v.Set {
		return cur, nil
	}
	if v.Null {
		return nil, nil
	}
	if err := CheckMember(ctx, people, v.V); err != nil {
		return nil, err
	}
	return &v.V, nil
}

func style(color, icon patch.Opt[string], c, i string) (string, string, error) {
	if color.Set {
		if color.Null || !colorRE.MatchString(color.V) {
			return "", "", apperr.InvalidError("color must be #RRGGBB")
		}
		c = color.V
	}
	if icon.Set {
		if icon.Null || !slices.Contains(Icons, icon.V) {
			return "", "", apperr.InvalidError("icon must be one of " + strings.Join(Icons, ", "))
		}
		i = icon.V
	}
	return c, i, nil
}
