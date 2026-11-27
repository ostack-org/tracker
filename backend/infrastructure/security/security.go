// Package security implements password hashing, access tokens and opaque
// secrets.
package security

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"

	identity "app/domain/identity"
	"app/shared/apperr"
)

const (
	accessTTL = 15 * time.Minute
	issuer    = "api"
)

// Passwords hashes with bcrypt.
type Passwords struct{ dummy []byte }

func NewPasswords() (Passwords, error) {
	// Compared when a login email is unknown, so response time does not reveal it.
	dummy, err := bcrypt.GenerateFromPassword([]byte(rand.Text()), bcrypt.DefaultCost)
	return Passwords{dummy}, err
}

func (Passwords) Hash(password string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	return string(h), err
}

func (p Passwords) Matches(hash *string, password string) bool {
	against := p.dummy
	if hash != nil {
		against = []byte(*hash)
	}
	return bcrypt.CompareHashAndPassword(against, []byte(password)) == nil && hash != nil
}

// JWT signs access tokens with a shared secret.
type JWT struct{ Secret []byte }

func (j JWT) Issue(user, session uuid.UUID) (string, int, error) {
	now := time.Now()
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.RegisteredClaims{
		Issuer: issuer, Subject: user.String(), ID: session.String(),
		IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(accessTTL)),
	}).SignedString(j.Secret)
	return token, int(accessTTL.Seconds()), err
}

func (j JWT) Read(token string) (uuid.UUID, uuid.UUID, error) {
	var c jwt.RegisteredClaims
	_, err := jwt.ParseWithClaims(token, &c, func(*jwt.Token) (any, error) { return j.Secret, nil },
		jwt.WithValidMethods([]string{"HS256"}), jwt.WithIssuer(issuer), jwt.WithExpirationRequired())
	if err != nil {
		return uuid.Nil, uuid.Nil, apperr.ErrUnauthorized
	}
	user, err1 := uuid.Parse(c.Subject)
	session, err2 := uuid.Parse(c.ID)
	if err1 != nil || err2 != nil || session == uuid.Nil {
		return uuid.Nil, uuid.Nil, apperr.ErrUnauthorized
	}
	return user, session, nil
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
