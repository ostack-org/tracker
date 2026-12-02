// Package security implements password hashing, access tokens and opaque
// secrets, with nothing but the standard library.
package security

import (
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	identity "app/domain/identity"
	"app/shared/apperr"
	"app/shared/uuid"
)

const (
	accessTTL = 15 * time.Minute
	issuer    = "api"
)

// Passwords hashes with PBKDF2-HMAC-SHA256 and a random salt. A hash reads
// `pbkdf2-sha256$iterations$salt$key`, so the cost can rise later without
// locking anyone out.
type Passwords struct {
	dummy      string
	iterations int
}

const (
	hashScheme     = "pbkdf2-sha256"
	hashIterations = 600_000 // OWASP's figure for PBKDF2-HMAC-SHA256
	hashSaltBytes  = 16
	hashKeyBytes   = 32
	hashMaxCost    = 10_000_000 // a stored hash never asks for more than this
)

// NewPasswords hashes at the cost production should pay.
func NewPasswords() (Passwords, error) { return NewPasswordsWithCost(hashIterations) }

// NewPasswordsWithCost sets the iterations of new hashes; tests use a low one to
// stay fast. Stored hashes carry their own, so the cost can change at any time.
func NewPasswordsWithCost(iterations int) (Passwords, error) {
	p := Passwords{iterations: iterations}
	// Compared when a login email is unknown, so response time does not reveal it.
	dummy, err := p.Hash(rand.Text())
	p.dummy = dummy
	return p, err
}

func (p Passwords) Hash(password string) (string, error) {
	salt := make([]byte, hashSaltBytes)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key, err := pbkdf2.Key(sha256.New, password, salt, p.iterations, hashKeyBytes)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%s$%d$%s$%s", hashScheme, p.iterations,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key)), nil
}

func (p Passwords) Matches(hash *string, password string) bool {
	against := p.dummy
	if hash != nil {
		against = *hash
	}
	ok := matches(against, password)
	return ok && hash != nil
}

// matches takes as long for a wrong password as for a right one. A hash in a
// form it doesn't know never matches.
func matches(hash, password string) bool {
	parts := strings.Split(hash, "$")
	if len(parts) != 4 || parts[0] != hashScheme {
		return false
	}
	iterations, err := strconv.Atoi(parts[1])
	salt, err2 := base64.RawStdEncoding.DecodeString(parts[2])
	want, err3 := base64.RawStdEncoding.DecodeString(parts[3])
	if err != nil || err2 != nil || err3 != nil || iterations < 1 || iterations > hashMaxCost || len(want) == 0 {
		return false
	}
	got, err := pbkdf2.Key(sha256.New, password, salt, iterations, len(want))
	return err == nil && subtle.ConstantTimeCompare(got, want) == 1
}

// JWT signs access tokens with a shared secret: HMAC-SHA256 over the compact
// form of RFC 7519, `header.claims.signature`, each part in base64url.
type JWT struct{ Secret []byte }

type jwtHeader struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
}

type jwtClaims struct {
	Issuer  string `json:"iss"`
	Subject string `json:"sub"`
	ID      string `json:"jti"`
	Issued  int64  `json:"iat"`
	Expires *int64 `json:"exp"`
}

var b64 = base64.RawURLEncoding

func (j JWT) sign(signing string) string {
	mac := hmac.New(sha256.New, j.Secret)
	mac.Write([]byte(signing))
	return b64.EncodeToString(mac.Sum(nil))
}

func (j JWT) Issue(user, session uuid.UUID) (string, int, error) {
	now := time.Now()
	exp := now.Add(accessTTL).Unix()
	header, err := json.Marshal(jwtHeader{Alg: "HS256", Typ: "JWT"})
	if err != nil {
		return "", 0, err
	}
	claims, err := json.Marshal(jwtClaims{
		Issuer: issuer, Subject: user.String(), ID: session.String(), Issued: now.Unix(), Expires: &exp,
	})
	if err != nil {
		return "", 0, err
	}
	signing := b64.EncodeToString(header) + "." + b64.EncodeToString(claims)
	return signing + "." + j.sign(signing), int(accessTTL.Seconds()), nil
}

func (j JWT) Read(token string) (uuid.UUID, uuid.UUID, error) {
	user, session, ok := j.read(token, time.Now())
	if !ok {
		return uuid.Nil, uuid.Nil, apperr.ErrUnauthorized
	}
	return user, session, nil
}

func (j JWT) read(token string, now time.Time) (user, session uuid.UUID, ok bool) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 || !hmac.Equal([]byte(j.sign(parts[0]+"."+parts[1])), []byte(parts[2])) {
		return uuid.Nil, uuid.Nil, false
	}
	rawHeader, err1 := b64.DecodeString(parts[0])
	rawClaims, err2 := b64.DecodeString(parts[1])
	var h jwtHeader
	var c jwtClaims
	if err1 != nil || err2 != nil || json.Unmarshal(rawHeader, &h) != nil || json.Unmarshal(rawClaims, &c) != nil {
		return uuid.Nil, uuid.Nil, false
	}
	if h.Alg != "HS256" || c.Issuer != issuer || c.Expires == nil || !now.Before(time.Unix(*c.Expires, 0)) {
		return uuid.Nil, uuid.Nil, false
	}
	user, err1 = uuid.Parse(c.Subject)
	session, err2 = uuid.Parse(c.ID)
	if err1 != nil || err2 != nil || session == uuid.Nil {
		return uuid.Nil, uuid.Nil, false
	}
	return user, session, true
}

// Secrets makes opaque tokens.
type Secrets struct{}

func (Secrets) Random() string { return rand.Text() + rand.Text() }

func (Secrets) APIToken() string {
	raw := make([]byte, 32)
	rand.Read(raw)
	return identity.APIPrefix + base64.RawURLEncoding.EncodeToString(raw)
}

// Hash fingerprints a token. Tokens are high-entropy random values, so a plain
// SHA-256 is sufficient.
func (Secrets) Hash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
