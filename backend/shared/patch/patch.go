// Package patch describes the fields of a partial update.
package patch

import "encoding/json"

// Opt is a PATCH field: absent, null (clear) or a value.
type Opt[T any] struct {
	Set, Null bool
	V         T
}

func (o *Opt[T]) UnmarshalJSON(b []byte) error {
	o.Set = true
	if string(b) == "null" {
		o.Null = true
		return nil
	}
	return json.Unmarshal(b, &o.V)
}
