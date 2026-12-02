package mcp

import (
	"encoding"
	"fmt"
	"reflect"
	"strings"
)

var textUnmarshaler = reflect.TypeFor[encoding.TextUnmarshaler]()

// schema is a JSON Schema for the arguments of a tool, read from the Go type
// that receives them. The field's `json` tag names it, and `omitempty` makes it
// optional. Its `jsonschema` tag is the description the agent sees.
type schema = map[string]any

// inputSchema describes a struct as an object that accepts no other fields.
func inputSchema(t reflect.Type) (schema, error) {
	for t.Kind() == reflect.Pointer {
		t = t.Elem()
	}
	if t.Kind() != reflect.Struct {
		return nil, fmt.Errorf("tool arguments must be a struct, not %s", t)
	}
	props := schema{}
	required := []string{}
	if err := addFields(t, props, &required); err != nil {
		return nil, err
	}
	s := schema{"type": "object", "properties": props, "additionalProperties": false}
	if len(required) > 0 {
		s["required"] = required
	}
	return s, nil
}

// addFields adds the fields of t, and of structs embedded in it, as encoding/json
// reads them.
func addFields(t reflect.Type, props schema, required *[]string) error {
	for i := range t.NumField() {
		f := t.Field(i)
		tag, hasTag := f.Tag.Lookup("json")
		name, opts, _ := strings.Cut(tag, ",")
		if tag == "-" || (!f.IsExported() && !f.Anonymous) {
			continue
		}
		if f.Anonymous && name == "" && indirect(f.Type).Kind() == reflect.Struct {
			if err := addFields(indirect(f.Type), props, required); err != nil {
				return err
			}
			continue
		}
		if !f.IsExported() {
			continue
		}
		if name == "" {
			name = f.Name
		}
		s, err := typeSchema(f.Type)
		if err != nil {
			return fmt.Errorf("field %s: %w", f.Name, err)
		}
		if d := f.Tag.Get("jsonschema"); d != "" {
			s["description"] = d
		}
		props[name] = s
		optional := hasTag && (strings.Contains(","+opts+",", ",omitempty,") || strings.Contains(","+opts+",", ",omitzero,"))
		if !optional {
			*required = append(*required, name)
		}
	}
	return nil
}

func indirect(t reflect.Type) reflect.Type {
	for t.Kind() == reflect.Pointer {
		t = t.Elem()
	}
	return t
}

func typeSchema(t reflect.Type) (schema, error) {
	t = indirect(t)
	if reflect.PointerTo(t).Implements(textUnmarshaler) {
		return schema{"type": "string"}, nil
	}
	switch t.Kind() {
	case reflect.String:
		return schema{"type": "string"}, nil
	case reflect.Bool:
		return schema{"type": "boolean"}, nil
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64,
		reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return schema{"type": "integer"}, nil
	case reflect.Float32, reflect.Float64:
		return schema{"type": "number"}, nil
	case reflect.Slice, reflect.Array:
		items, err := typeSchema(t.Elem())
		if err != nil {
			return nil, err
		}
		return schema{"type": "array", "items": items}, nil
	case reflect.Map:
		if t.Key().Kind() != reflect.String {
			return nil, fmt.Errorf("map keys must be strings, not %s", t.Key())
		}
		values, err := typeSchema(t.Elem())
		if err != nil {
			return nil, err
		}
		if len(values) == 0 {
			values = nil
		}
		s := schema{"type": "object", "additionalProperties": true}
		if values != nil {
			s["additionalProperties"] = values
		}
		return s, nil
	case reflect.Interface:
		return schema{}, nil // any value
	case reflect.Struct:
		props, required := schema{}, []string{}
		if err := addFields(t, props, &required); err != nil {
			return nil, err
		}
		s := schema{"type": "object", "properties": props}
		if len(required) > 0 {
			s["required"] = required
		}
		return s, nil
	}
	return nil, fmt.Errorf("cannot describe %s", t)
}
