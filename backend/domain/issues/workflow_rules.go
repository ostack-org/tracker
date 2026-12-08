package issues

import (
	"errors"
	"slices"
	"strconv"
	"strings"

	"app/shared/apperr"
	"app/shared/uuid"
)

// Rule is one rule of a transition. Its type names a kind from ruleKinds;
// Field and Value configure the kinds that need them.
type Rule struct {
	Type  string `json:"type"`
	Field string `json:"field,omitempty"`
	Value string `json:"value,omitempty"`
}

// Rules guard a transition and act on it:
//   - conditions decide who may take it, and hide it from everyone else;
//   - validators check the issue and the request before it moves;
//   - actions change the issue after it moves.
type Rules struct {
	Conditions []Rule `json:"conditions"`
	// AnyCondition lets one passing condition suffice instead of all of them.
	AnyCondition bool   `json:"any_condition"`
	Validators   []Rule `json:"validators"`
	Actions      []Rule `json:"actions"`
}

// Facts are what rules decide on. Labels, the custom fields with values, open
// sub-tasks and the comment matter to validators only.
type Facts struct {
	Actor      uuid.UUID
	Agent      string // the coding agent acting for Actor; empty for a person
	SpaceAdmin bool
	Issue      Record

	Labels       []string
	FilledFields map[uuid.UUID]bool // custom fields with a value
	Inapplicable map[uuid.UUID]bool // custom fields that don't apply to the issue's type
	FieldNames   map[uuid.UUID]string
	OpenSubtasks int
	Comment      string
}

// Effects are the changes actions make after a transition.
type Effects struct {
	Assign    bool
	Assignee  *uuid.UUID
	AddLabels []string
}

type stage int

const (
	condition stage = iota
	validator
	action
)

// ruleKind is one kind of rule. Adding a kind is adding an entry here.
type ruleKind struct {
	stage stage
	field bool // needs Field
	value bool // needs Value
	// check returns why a condition or validator fails, or "".
	check func(Rule, Facts) string
	apply func(Rule, Facts, *Effects)
}

// RequiredFields are the built-in fields a field_required validator can name;
// it can also name a custom field by id.
var RequiredFields = []string{"assignee", "priority", "description", "labels"}

var ruleKinds = map[string]ruleKind{
	"assignee": {stage: condition, check: func(_ Rule, f Facts) string {
		if f.Issue.AssigneeID != nil && *f.Issue.AssigneeID == f.Actor {
			return ""
		}
		return "only the assignee"
	}},
	"reporter": {stage: condition, check: func(_ Rule, f Facts) string {
		if f.Issue.ReporterID != nil && *f.Issue.ReporterID == f.Actor {
			return ""
		}
		return "only the reporter"
	}},
	"space_admin": {stage: condition, check: func(_ Rule, f Facts) string {
		if f.SpaceAdmin {
			return ""
		}
		return "only a space admin"
	}},
	"person": {stage: condition, check: func(_ Rule, f Facts) string {
		if f.Agent == "" {
			return ""
		}
		return "only a person, not a coding agent,"
	}},

	"field_required": {stage: validator, field: true, check: func(r Rule, f Facts) string {
		if f.filled(r.Field) || f.inapplicable(r.Field) {
			return ""
		}
		return f.fieldName(r.Field) + " is required"
	}},
	"subtasks_done": {stage: validator, check: func(_ Rule, f Facts) string {
		switch f.OpenSubtasks {
		case 0:
			return ""
		case 1:
			return "finish its open sub-task first"
		}
		return "finish its " + strconv.Itoa(f.OpenSubtasks) + " open sub-tasks first"
	}},
	"comment_required": {stage: validator, check: func(_ Rule, f Facts) string {
		if strings.TrimSpace(f.Comment) != "" {
			return ""
		}
		return "a comment is required"
	}},

	"assign_actor": {stage: action, apply: func(_ Rule, f Facts, e *Effects) {
		e.Assign, e.Assignee = true, &f.Actor
	}},
	"unassign": {stage: action, apply: func(_ Rule, _ Facts, e *Effects) {
		e.Assign, e.Assignee = true, nil
	}},
	"add_label": {stage: action, value: true, apply: func(r Rule, _ Facts, e *Effects) {
		if !slices.Contains(e.AddLabels, r.Value) {
			e.AddLabels = append(e.AddLabels, r.Value)
		}
	}},
}

func (f Facts) filled(field string) bool {
	switch field {
	case "assignee":
		return f.Issue.AssigneeID != nil
	case "priority":
		return f.Issue.PriorityID != nil
	case "description":
		return f.Issue.Description != nil && strings.TrimSpace(*f.Issue.Description) != ""
	case "labels":
		return len(f.Labels) > 0
	}
	id, err := uuid.Parse(field)
	return err == nil && f.FilledFields[id]
}

// inapplicable is a custom field the issue's type doesn't take, which no
// validator can require.
func (f Facts) inapplicable(field string) bool {
	id, err := uuid.Parse(field)
	return err == nil && f.Inapplicable[id]
}

func (f Facts) fieldName(field string) string {
	if id, err := uuid.Parse(field); err == nil {
		if n, ok := f.FieldNames[id]; ok {
			return strconv.Quote(n)
		}
		return "a field that no longer exists"
	}
	return field
}

const maxRules = 20

// Check validates the rules and fills in empty lists.
func (r Rules) Check() (Rules, error) {
	for _, l := range []struct {
		rules *[]Rule
		stage stage
		what  string
	}{{&r.Conditions, condition, "condition"}, {&r.Validators, validator, "validator"}, {&r.Actions, action, "action"}} {
		if *l.rules == nil {
			*l.rules = []Rule{}
		}
		if len(*l.rules) > maxRules {
			return r, errors.New("at most " + strconv.Itoa(maxRules) + " " + l.what + "s")
		}
		for i, rule := range *l.rules {
			k, ok := ruleKinds[rule.Type]
			if !ok || k.stage != l.stage {
				return r, errors.New("unknown " + l.what + " " + strconv.Quote(rule.Type))
			}
			rule.Field, rule.Value = strings.TrimSpace(rule.Field), strings.TrimSpace(rule.Value)
			if !k.field {
				rule.Field = ""
			} else if _, err := uuid.Parse(rule.Field); err != nil && !slices.Contains(RequiredFields, rule.Field) {
				return r, errors.New(rule.Type + " needs a field: " + strings.Join(RequiredFields, ", ") + " or a custom field id")
			}
			if !k.value {
				rule.Value = ""
			} else if rule.Type == "add_label" {
				labels, err := CleanLabels([]string{rule.Value})
				if err != nil || len(labels) != 1 {
					return r, errors.New("add_label needs one label without spaces")
				}
				rule.Value = labels[0]
			}
			(*l.rules)[i] = rule
		}
	}
	return r, nil
}

// CustomFields are the custom fields the validators name.
func (r Rules) CustomFields() []uuid.UUID {
	var out []uuid.UUID
	for _, v := range r.Validators {
		if id, err := uuid.Parse(v.Field); err == nil && v.Type == "field_required" {
			out = append(out, id)
		}
	}
	return out
}

// NeedsComment reports whether the transition requires a comment.
func (r Rules) NeedsComment() bool {
	return slices.ContainsFunc(r.Validators, func(v Rule) bool { return v.Type == "comment_required" })
}

// Allowed reports whether the actor may take the transition, and if not,
// who may. A rule this version doesn't know fails closed.
func (r Rules) Allowed(f Facts) (bool, string) {
	if len(r.Conditions) == 0 {
		return true, ""
	}
	var reasons []string
	for _, c := range r.Conditions {
		why := "a rule Syncroom doesn't support"
		if k, ok := ruleKinds[c.Type]; ok && k.stage == condition {
			why = k.check(c, f)
		}
		if why == "" && r.AnyCondition {
			return true, ""
		}
		if why != "" {
			if !r.AnyCondition {
				return false, why
			}
			reasons = append(reasons, why)
		}
	}
	if r.AnyCondition {
		return false, strings.Join(reasons, " or ")
	}
	return true, ""
}

// ForbiddenTransition is the error for a transition the actor may not take.
func ForbiddenTransition(t Transition, who string) error {
	return apperr.ForbiddenError(who + " can take " + strconv.Quote(t.Name))
}

// Validate checks the validators and reports every failure at once.
func (r Rules) Validate(f Facts) error {
	var problems []string
	for _, v := range r.Validators {
		why := "it uses a rule Syncroom doesn't support"
		if k, ok := ruleKinds[v.Type]; ok && k.stage == validator {
			why = k.check(v, f)
		}
		if why != "" {
			problems = append(problems, why)
		}
	}
	if len(problems) > 0 {
		return apperr.InvalidError("can't move yet: " + strings.Join(problems, "; "))
	}
	return nil
}

// Effects are what the actions change.
func (r Rules) Effects(f Facts) Effects {
	var e Effects
	for _, a := range r.Actions {
		if k, ok := ruleKinds[a.Type]; ok && k.stage == action {
			k.apply(a, f, &e)
		}
	}
	return e
}
