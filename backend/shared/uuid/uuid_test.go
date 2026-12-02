package uuid

import (
	"encoding/json"
	"testing"
)

func TestNewIsVersion4(t *testing.T) {
	seen := map[UUID]bool{}
	for range 1000 {
		u := New()
		if u[6]>>4 != 4 || u[8]>>6 != 2 {
			t.Fatalf("%s is not a version 4 identifier", u)
		}
		if seen[u] {
			t.Fatalf("%s repeated", u)
		}
		seen[u] = true
	}
}

func TestParseRoundTrip(t *testing.T) {
	const s = "123e4567-e89b-42d3-a456-426614174000"
	u, err := Parse(s)
	if err != nil || u.String() != s {
		t.Fatalf("Parse(%q) = %v, %v", s, u, err)
	}
	if upper, err := Parse("123E4567-E89B-42D3-A456-426614174000"); err != nil || upper != u {
		t.Fatalf("upper case: %v, %v", upper, err)
	}
	if Nil.String() != "00000000-0000-0000-0000-000000000000" {
		t.Fatalf("Nil is %s", Nil)
	}
}

func TestParseRefusesBadText(t *testing.T) {
	for _, s := range []string{
		"", "nope", "123e4567e89b42d3a456426614174000",
		"123e4567-e89b-42d3-a456-42661417400", "123e4567-e89b-42d3-a456-4266141740000",
		"123e4567-e89b-42d3-a456-42661417400g", "{123e4567-e89b-42d3-a456-426614174000}",
	} {
		if _, err := Parse(s); err == nil {
			t.Errorf("Parse(%q) accepted", s)
		}
	}
}

func TestJSON(t *testing.T) {
	type doc struct {
		ID  UUID            `json:"id"`
		Ptr *UUID           `json:"ptr"`
		Map map[UUID]string `json:"map"`
	}
	id := New()
	in := doc{ID: id, Ptr: &id, Map: map[UUID]string{id: "x"}}
	b, err := json.Marshal(in)
	if err != nil {
		t.Fatal(err)
	}
	var out doc
	if err := json.Unmarshal(b, &out); err != nil {
		t.Fatal(err)
	}
	if out.ID != id || *out.Ptr != id || out.Map[id] != "x" {
		t.Fatalf("%s came back as %+v", b, out)
	}
	if json.Unmarshal([]byte(`{"id":"nope"}`), &out) == nil {
		t.Fatal("a bad identifier was accepted")
	}
}

func TestScan(t *testing.T) {
	want := New()
	for _, src := range []any{want.String(), []byte(want.String()), want[:]} {
		var got UUID
		if err := got.Scan(src); err != nil || got != want {
			t.Errorf("Scan(%T) = %v, %v", src, got, err)
		}
	}
	var got UUID
	if got.Scan(42) == nil {
		t.Error("Scan accepted an int")
	}
}
