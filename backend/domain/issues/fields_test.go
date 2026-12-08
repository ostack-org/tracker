package issues

import (
	"testing"

	"app/shared/uuid"
)

func TestFieldIssueTypes(t *testing.T) {
	story, task := uuid.New(), uuid.New()
	types := []ConfigType{{ID: story, Name: "Story"}, {ID: task, Name: "Task"}}
	points := Field{ID: uuid.New(), Name: "Story points", IssueTypes: []uuid.UUID{story}}
	team := Field{ID: uuid.New(), Name: "Team", IssueTypes: []uuid.UUID{}}

	if !points.AppliesTo(story) || points.AppliesTo(task) || !team.AppliesTo(task) {
		t.Fatal("a limited field applies to its types only; an open one to all")
	}
	if err := points.CheckApplies(types[1]); err == nil || err.Error() != `"Story points" doesn't apply to Task work items` {
		t.Fatalf("refusal: %v", err)
	}

	got, err := CleanIssueTypes([]string{"story", story.String()}, types)
	if err != nil || len(got) != 1 || got[0] != story {
		t.Fatalf("types by name and id, once: %v %v", got, err)
	}
	if _, err := CleanIssueTypes([]string{"Epic"}, types); err == nil {
		t.Fatal("unknown type accepted")
	}
	if got, _ := CleanIssueTypes(nil, types); got != nil {
		t.Fatalf("none is all types: %v", got)
	}

	// A required field that doesn't apply to the type is not asked for.
	items := []LayoutItem{{Key: points.ID.String(), Required: true}}
	fields := []Field{points}
	if err := MissingRequired(items, fields, task, 0, nil, nil); err != nil {
		t.Fatalf("task asked for story points: %v", err)
	}
	if err := MissingRequired(items, fields, story, 0, nil, nil); err == nil {
		t.Fatal("story not asked for story points")
	}

	// Nor can a transition require it.
	rules := Rules{Validators: []Rule{{Type: "field_required", Field: points.ID.String()}}}
	f := Facts{FieldNames: map[uuid.UUID]string{points.ID: points.Name}}
	if err := rules.Validate(f); err == nil {
		t.Fatal("empty story points passed the validator")
	}
	f.Inapplicable = map[uuid.UUID]bool{points.ID: true}
	if err := rules.Validate(f); err != nil {
		t.Fatalf("validator required a field the type doesn't take: %v", err)
	}
}
