package mcp

import (
	"encoding/json"
	"reflect"
	"testing"
)

type inner struct {
	Spaces []string `json:"spaces,omitempty" jsonschema:"space keys, e.g. PAY"`
	Text   string   `json:"text,omitempty"`
}

type sample struct {
	inner
	Key      string         `json:"key" jsonschema:"issue key, e.g. PAY-12"`
	Count    *int           `json:"count,omitempty"`
	Ratio    float64        `json:"ratio,omitempty"`
	Done     bool           `json:"done,omitempty"`
	Fields   map[string]any `json:"fields,omitempty"`
	Tags     []string       `json:"tags"`
	Skipped  string         `json:"-"`
	hidden   string
	Untagged string
}

func TestInputSchema(t *testing.T) {
	got, err := inputSchema(reflect.TypeFor[sample]())
	if err != nil {
		t.Fatal(err)
	}
	gotJSON, _ := json.Marshal(got)
	const want = `{"additionalProperties":false,"properties":{` +
		`"Untagged":{"type":"string"},` +
		`"count":{"type":"integer"},` +
		`"done":{"type":"boolean"},` +
		`"fields":{"additionalProperties":true,"type":"object"},` +
		`"key":{"description":"issue key, e.g. PAY-12","type":"string"},` +
		`"ratio":{"type":"number"},` +
		`"spaces":{"description":"space keys, e.g. PAY","items":{"type":"string"},"type":"array"},` +
		`"tags":{"items":{"type":"string"},"type":"array"},` +
		`"text":{"type":"string"}},` +
		`"required":["key","tags","Untagged"],"type":"object"}`
	if string(gotJSON) != want {
		t.Fatalf("got\n%s\nwant\n%s", gotJSON, want)
	}
}

func TestInputSchemaRefusesWhatItCannotDescribe(t *testing.T) {
	for name, v := range map[string]any{
		"not a struct": 3,
		"a channel":    struct{ C chan int }{},
		"int keys":     struct{ M map[int]string }{},
	} {
		if _, err := inputSchema(reflect.TypeOf(v)); err == nil {
			t.Errorf("%s was accepted", name)
		}
	}
}
