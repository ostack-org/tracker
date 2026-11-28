package issues

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	domain "app/domain/issues"
	db "app/infrastructure/postgres"
	"app/infrastructure/postgres/store"
	"app/shared/apperr"
)

// Rules are stored as rows of workflow_rules: one condition_group holding the
// conditions and whether any or all must pass, then validators and
// post-functions in order. A rule this version doesn't support (from an
// import) keeps a type no rule kind has, so it fails closed.

type ruleConfig struct {
	Field string `json:"field,omitempty"`
	Value string `json:"value,omitempty"`
}

func (r repository) Workflow(ctx context.Context, space, issueType uuid.UUID) (uuid.UUID, error) {
	return r.q.IssueWorkflow(ctx, store.IssueWorkflowParams{SpaceID: space, TypeID: issueType})
}

func (r repository) InitialStatus(ctx context.Context, workflow uuid.UUID) (uuid.UUID, error) {
	id, err := r.q.InitialStatus(ctx, workflow)
	return id, db.MapError(err)
}

func (r repository) Transitions(ctx context.Context, workflow, from, space uuid.UUID) ([]domain.Transition, error) {
	rows, err := r.q.ListTransitions(ctx, store.ListTransitionsParams{WorkflowID: workflow, StatusID: from, SpaceID: space})
	if err != nil {
		return nil, err
	}
	out := []domain.Transition{}
	ids := make([]uuid.UUID, len(rows))
	for i, t := range rows {
		ids[i] = t.ID
	}
	rules, err := r.rules(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, t := range rows {
		rs := rules[t.ID]
		out = append(out, domain.Transition{ID: t.ID, Name: t.Name, Rules: rs, CommentRequired: rs.NeedsComment(),
			ToStatus: domain.Status{ID: t.ToStatusID, Name: t.ToStatusName, Category: t.ToStatusCategory, Color: t.ToStatusColor}})
	}
	return out, nil
}

func (r repository) HasStatus(ctx context.Context, workflow, status uuid.UUID) (bool, error) {
	return r.q.StatusInWorkflow(ctx, store.StatusInWorkflowParams{WorkflowID: workflow, StatusID: status})
}

func (r repository) rules(ctx context.Context, transitions []uuid.UUID) (map[uuid.UUID]domain.Rules, error) {
	rows, err := r.q.TransitionRules(ctx, transitions)
	out := map[uuid.UUID]domain.Rules{}
	for _, row := range rows {
		rs := out[row.TransitionID]
		if row.Kind == "condition_group" {
			rs.AnyCondition = row.Operator != nil && *row.Operator == "or"
			out[row.TransitionID] = rs
			continue
		}
		var c ruleConfig
		_ = json.Unmarshal(row.Config, &c)
		rule := domain.Rule{Type: row.Name, Field: c.Field, Value: c.Value}
		if !row.IsSupported {
			rule.Type = "unsupported:" + row.Name
		}
		switch row.Kind {
		case "condition":
			rs.Conditions = append(rs.Conditions, rule)
		case "validator":
			rs.Validators = append(rs.Validators, rule)
		case "post_function":
			rs.Actions = append(rs.Actions, rule)
		}
		out[row.TransitionID] = rs
	}
	return out, err
}

func (r repository) Workflows(ctx context.Context, space *uuid.UUID) ([]domain.Workflow, error) {
	return r.workflows(ctx, store.ListWorkflowsParams{SpaceID: space})
}

func (r repository) WorkflowDefinition(ctx context.Context, id uuid.UUID) (domain.Workflow, *uuid.UUID, error) {
	owner, err := r.q.WorkflowOwner(ctx, id)
	if err != nil {
		return domain.Workflow{}, nil, db.MapError(err)
	}
	ws, err := r.workflows(ctx, store.ListWorkflowsParams{SpaceID: owner, ID: &id})
	if err == nil && len(ws) == 0 {
		err = apperr.ErrNotFound
	}
	if err != nil {
		return domain.Workflow{}, nil, err
	}
	return ws[0], owner, nil
}

func (r repository) workflows(ctx context.Context, p store.ListWorkflowsParams) ([]domain.Workflow, error) {
	rows, err := r.q.ListWorkflows(ctx, p)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Workflow, len(rows))
	ids := make([]uuid.UUID, len(rows))
	at := map[uuid.UUID]int{}
	for i, w := range rows {
		out[i] = domain.Workflow{ID: w.ID, Name: w.Name, Space: w.SpaceKey, Default: w.IsDefault, Version: w.Version,
			InitialStatus: w.InitialStatus, Statuses: []domain.WorkflowStatus{}, Transitions: []domain.WorkflowTransition{}}
		ids[i], at[w.ID] = w.ID, i
	}
	steps, err := r.q.WorkflowSteps(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, s := range steps {
		w := &out[at[s.WorkflowID]]
		w.Statuses = append(w.Statuses, domain.WorkflowStatus{ID: s.ID, Name: s.Name, Category: s.Category, Space: s.SpaceKey,
			Position: position(s.Layout)})
	}
	ts, err := r.q.WorkflowTransitions(ctx, ids)
	if err != nil {
		return nil, err
	}
	tids := make([]uuid.UUID, len(ts))
	for i, t := range ts {
		tids[i] = t.ID
	}
	rules, err := r.rules(ctx, tids)
	if err != nil {
		return nil, err
	}
	for _, t := range ts {
		w := &out[at[t.WorkflowID]]
		w.Transitions = append(w.Transitions, domain.WorkflowTransition{ID: &t.ID, Name: t.Name, From: t.FromStatuses, To: t.ToStatusID,
			Rules: withEmptyLists(rules[t.ID])})
	}
	return out, nil
}

// position reads a step's place on the diagram; a step never placed, or
// placed in a shape this version doesn't read, has none.
func position(layout []byte) *domain.Position {
	var p domain.Position
	if len(layout) == 0 || json.Unmarshal(layout, &p) != nil {
		return nil
	}
	return &p
}

// withEmptyLists keeps the rules as stored, unsupported ones included, with
// lists instead of nils.
func withEmptyLists(rs domain.Rules) domain.Rules {
	for _, l := range []*[]domain.Rule{&rs.Conditions, &rs.Validators, &rs.Actions} {
		if *l == nil {
			*l = []domain.Rule{}
		}
	}
	return rs
}

func (r repository) CreateWorkflow(ctx context.Context, space *uuid.UUID, d domain.WorkflowDraft) (uuid.UUID, error) {
	id, err := r.q.CreateWorkflow(ctx, store.CreateWorkflowParams{SpaceID: space, Name: d.Name})
	if err != nil {
		return id, db.MapError(err)
	}
	return id, r.define(ctx, id, d)
}

func (r repository) SaveWorkflow(ctx context.Context, id uuid.UUID, version int32, d domain.WorkflowDraft) (bool, error) {
	n, err := r.q.UpdateWorkflow(ctx, store.UpdateWorkflowParams{ID: id, Name: d.Name, ExpectedVersion: version})
	if err != nil || n == 0 {
		return false, db.MapError(err)
	}
	if err := r.q.ClearWorkflowTransitions(ctx, id); err != nil {
		return false, err
	}
	if err := r.q.DropWorkflowSteps(ctx, store.DropWorkflowStepsParams{WorkflowID: id, Keep: d.Statuses}); err != nil {
		return false, err
	}
	return true, r.define(ctx, id, d)
}

// define writes the steps, transitions and rules of a workflow that has none.
func (r repository) define(ctx context.Context, id uuid.UUID, d domain.WorkflowDraft) error {
	for _, s := range d.Statuses {
		var layout []byte
		if p, ok := d.Layout[s]; ok {
			layout, _ = json.Marshal(p)
		}
		if err := r.q.AddWorkflowStep(ctx, store.AddWorkflowStepParams{WorkflowID: id, StatusID: s, Layout: layout}); err != nil {
			return err
		}
	}
	initial := d.InitialStatus
	if err := r.q.AddWorkflowTransition(ctx, store.AddWorkflowTransitionParams{
		ID: uuid.New(), WorkflowID: id, Name: "Create", Kind: "initial", ToStatusID: &initial}); err != nil {
		return err
	}
	for _, t := range d.Transitions {
		tid, kind, to := uuid.New(), "global", t.To
		if t.ID != nil {
			tid = *t.ID
		}
		if len(t.From) > 0 {
			kind = "directed"
		}
		if err := r.q.AddWorkflowTransition(ctx, store.AddWorkflowTransitionParams{
			ID: tid, WorkflowID: id, Name: t.Name, Kind: kind, ToStatusID: &to}); err != nil {
			return err
		}
		for _, f := range t.From {
			if err := r.q.AddTransitionSource(ctx, store.AddTransitionSourceParams{WorkflowID: id, TransitionID: tid, FromStatusID: f}); err != nil {
				return err
			}
		}
		if err := r.addRules(ctx, tid, t.Rules); err != nil {
			return err
		}
	}
	return nil
}

func (r repository) addRules(ctx context.Context, transition uuid.UUID, rs domain.Rules) error {
	pos := int32(0)
	add := func(parent *uuid.UUID, kind string, rule domain.Rule) error {
		config, _ := json.Marshal(ruleConfig{Field: rule.Field, Value: rule.Value})
		name := rule.Type
		pos++
		_, err := r.q.AddTransitionRule(ctx, store.AddTransitionRuleParams{
			TransitionID: transition, ParentID: parent, Kind: kind, Name: &name, Config: config, Position: pos})
		return err
	}
	if len(rs.Conditions) > 0 {
		op := "and"
		if rs.AnyCondition {
			op = "or"
		}
		group, err := r.q.AddTransitionRule(ctx, store.AddTransitionRuleParams{
			TransitionID: transition, Kind: "condition_group", Operator: &op, Config: []byte("{}")})
		if err != nil {
			return err
		}
		for _, c := range rs.Conditions {
			if err := add(&group, "condition", c); err != nil {
				return err
			}
		}
	}
	for _, v := range rs.Validators {
		if err := add(nil, "validator", v); err != nil {
			return err
		}
	}
	for _, a := range rs.Actions {
		if err := add(nil, "post_function", a); err != nil {
			return err
		}
	}
	return nil
}

func (r repository) DeleteWorkflow(ctx context.Context, id uuid.UUID) (bool, error) {
	return deleted(r.q.DeleteWorkflow(ctx, id))
}

func (r repository) DefaultWorkflow(ctx context.Context) (uuid.UUID, error) {
	id, err := r.q.DefaultWorkflow(ctx)
	return id, db.MapError(err)
}

func (r repository) SetDefaultWorkflow(ctx context.Context, id uuid.UUID) (bool, error) {
	if err := r.q.UnsetDefaultWorkflow(ctx); err != nil {
		return false, err
	}
	n, err := r.q.SetDefaultWorkflow(ctx, id)
	return n > 0, err
}

func (r repository) Stranded(ctx context.Context, workflow uuid.UUID, keep []uuid.UUID) ([]domain.Stranded, error) {
	return r.stranded(ctx, store.WorkflowStrandedParams{WorkflowID: workflow, Keep: keep})
}

func (r repository) StrandedInSpace(ctx context.Context, space, issueType uuid.UUID, keep []uuid.UUID) ([]domain.Stranded, error) {
	return r.stranded(ctx, store.WorkflowStrandedParams{Keep: keep, OnlySpace: &space, OnlyType: &issueType})
}

func (r repository) stranded(ctx context.Context, p store.WorkflowStrandedParams) ([]domain.Stranded, error) {
	rows, err := r.q.WorkflowStranded(ctx, p)
	var out []domain.Stranded
	for _, row := range rows {
		out = append(out, domain.Stranded{Status: row.Status, Count: row.Issues})
	}
	return out, err
}

func (r repository) Scheme(ctx context.Context, space uuid.UUID) (domain.WorkflowScheme, error) {
	out := domain.WorkflowScheme{Types: []domain.TypeWorkflow{}}
	id, err := r.q.SpaceWorkflowSchemeID(ctx, space)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return out, err
	}
	items, err := r.q.WorkflowSchemeItems(ctx, id)
	for _, it := range items {
		if it.IssueTypeID == nil {
			wf := it.WorkflowID
			out.Default = &wf
		} else {
			out.Types = append(out.Types, domain.TypeWorkflow{Type: *it.IssueTypeID, Workflow: it.WorkflowID})
		}
	}
	return out, err
}

func (r repository) SetScheme(ctx context.Context, space uuid.UUID, name string, s domain.WorkflowScheme) error {
	id, err := r.q.SpaceWorkflowSchemeID(ctx, space)
	if errors.Is(err, pgx.ErrNoRows) {
		if id, err = r.q.CreateWorkflowScheme(ctx, name); err == nil {
			err = r.q.LinkWorkflowScheme(ctx, store.LinkWorkflowSchemeParams{SpaceID: space, WorkflowSchemeID: &id})
		}
	}
	if err != nil {
		return err
	}
	if err := r.q.ClearWorkflowScheme(ctx, id); err != nil {
		return err
	}
	if s.Default != nil {
		if err := r.q.AddWorkflowSchemeItem(ctx, store.AddWorkflowSchemeItemParams{SchemeID: id, WorkflowID: *s.Default}); err != nil {
			return err
		}
	}
	for _, t := range s.Types {
		typ := t.Type
		if err := r.q.AddWorkflowSchemeItem(ctx, store.AddWorkflowSchemeItemParams{SchemeID: id, IssueTypeID: &typ, WorkflowID: t.Workflow}); err != nil {
			return err
		}
	}
	return nil
}

func (r repository) Assign(ctx context.Context, issue uuid.UUID, user *uuid.UUID) error {
	return r.q.AssignIssue(ctx, store.AssignIssueParams{ID: issue, AssigneeID: user})
}
