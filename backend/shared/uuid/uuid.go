// Package uuid is the identifier every context uses: a random 128-bit value
// that prints in the usual 8-4-4-4-12 form.
package uuid

import (
	"crypto/rand"
	"database/sql/driver"
	"encoding/hex"
	"errors"
	"fmt"
)

// UUID is a version 4 identifier. Its zero value is Nil. As an array of 16
// bytes it can be compared and used as a map key, and the Postgres driver
// reads and writes it as a uuid column.
type UUID [16]byte

// Nil is the zero identifier, the one that names nothing.
var Nil UUID

// New returns a random identifier. It panics if the system has no randomness,
// which no caller could recover from.
func New() UUID {
	var u UUID
	if _, err := rand.Read(u[:]); err != nil {
		panic("uuid: no randomness: " + err.Error())
	}
	u[6] = u[6]&0x0f | 0x40 // version 4
	u[8] = u[8]&0x3f | 0x80 // variant 10
	return u
}

// NewString is New as text.
func NewString() string { return New().String() }

// Parse reads the 36-character form, in either case.
func Parse(s string) (UUID, error) {
	var u UUID
	if len(s) != 36 || s[8] != '-' || s[13] != '-' || s[18] != '-' || s[23] != '-' {
		return u, fmt.Errorf("invalid UUID %q", s)
	}
	for i, at := range [16]int{0, 2, 4, 6, 9, 11, 14, 16, 19, 21, 24, 26, 28, 30, 32, 34} {
		if _, err := hex.Decode(u[i:i+1], []byte(s[at:at+2])); err != nil {
			return UUID{}, fmt.Errorf("invalid UUID %q", s)
		}
	}
	return u, nil
}

// MustParse is Parse for constants; it panics on a bad one.
func MustParse(s string) UUID {
	u, err := Parse(s)
	if err != nil {
		panic(err)
	}
	return u
}

func (u UUID) String() string {
	var b [36]byte
	hex.Encode(b[0:8], u[0:4])
	b[8] = '-'
	hex.Encode(b[9:13], u[4:6])
	b[13] = '-'
	hex.Encode(b[14:18], u[6:8])
	b[18] = '-'
	hex.Encode(b[19:23], u[8:10])
	b[23] = '-'
	hex.Encode(b[24:], u[10:])
	return string(b[:])
}

// MarshalText and UnmarshalText make JSON and URLs carry the text form.
func (u UUID) MarshalText() ([]byte, error) { return []byte(u.String()), nil }

func (u *UUID) UnmarshalText(text []byte) error {
	v, err := Parse(string(text))
	if err != nil {
		return err
	}
	*u = v
	return nil
}

// Value and Scan let database/sql read and write the text form.
func (u UUID) Value() (driver.Value, error) { return u.String(), nil }

func (u *UUID) Scan(src any) error {
	switch v := src.(type) {
	case nil:
		return nil
	case string:
		return u.UnmarshalText([]byte(v))
	case []byte:
		if len(v) == 16 {
			copy(u[:], v)
			return nil
		}
		return u.UnmarshalText(v)
	}
	return errors.New("uuid: cannot scan " + fmt.Sprintf("%T", src))
}
