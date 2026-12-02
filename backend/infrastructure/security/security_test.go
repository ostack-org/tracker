package security

import (
	"encoding/base64"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"app/shared/apperr"
	"app/shared/uuid"
)

func TestPasswordsMatchOnlyTheRightOne(t *testing.T) {
	p, err := NewPasswordsWithCost(1000)
	if err != nil {
		t.Fatal(err)
	}
	hash, err := p.Hash("correct horse battery")
	if err != nil {
		t.Fatal(err)
	}
	again, _ := p.Hash("correct horse battery")
	if hash == again {
		t.Fatal("two hashes of one password share a salt")
	}
	if !p.Matches(&hash, "correct horse battery") {
		t.Fatal("the right password was refused")
	}
	if p.Matches(&hash, "correct horse batterY") || p.Matches(&hash, "") {
		t.Fatal("a wrong password was accepted")
	}
	if p.Matches(nil, "correct horse battery") {
		t.Fatal("an unknown account matched")
	}
}

// What production uses.
func TestPasswordsDefaultCost(t *testing.T) {
	p, err := NewPasswords()
	if err != nil {
		t.Fatal(err)
	}
	hash, _ := p.Hash("long enough password")
	if !strings.HasPrefix(hash, "pbkdf2-sha256$600000$") || !p.Matches(&hash, "long enough password") {
		t.Fatalf("hash %q", hash)
	}
}

func TestPasswordsReadTheCostFromTheHash(t *testing.T) {
	cheap, _ := NewPasswordsWithCost(1000)
	hash, _ := cheap.Hash("long enough password")
	if !strings.HasPrefix(hash, "pbkdf2-sha256$1000$") {
		t.Fatalf("hash %q", hash)
	}
	dear, _ := NewPasswordsWithCost(5000)
	if !dear.Matches(&hash, "long enough password") {
		t.Fatal("a hash made at another cost was refused")
	}
}

func TestPasswordsRefuseHashesTheyDoNotKnow(t *testing.T) {
	p, _ := NewPasswordsWithCost(1000)
	for _, h := range []string{
		"", "plain", "$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012345",
		"pbkdf2-sha256$0$AAAA$AAAA", "pbkdf2-sha256$99999999999$AAAA$AAAA",
		"pbkdf2-sha256$600000$!!$AAAA", "pbkdf2-sha256$600000$AAAA$", "md5$1$AAAA$AAAA",
	} {
		if p.Matches(&h, "x") {
			t.Errorf("%q matched", h)
		}
	}
}

func TestJWTRoundTrip(t *testing.T) {
	j := JWT{Secret: []byte(strings.Repeat("k", 32))}
	user, session := uuid.New(), uuid.New()
	token, ttl, err := j.Issue(user, session)
	if err != nil || ttl != 900 {
		t.Fatalf("Issue: %v, %d", err, ttl)
	}
	if strings.Count(token, ".") != 2 {
		t.Fatalf("%q is not in compact form", token)
	}
	gotUser, gotSession, err := j.Read(token)
	if err != nil || gotUser != user || gotSession != session {
		t.Fatalf("Read: %v %v %v", gotUser, gotSession, err)
	}
}

// sign builds a token with any header and claims, signed with the secret.
func sign(j JWT, header, claims any) string {
	h, _ := json.Marshal(header)
	c, _ := json.Marshal(claims)
	signing := b64.EncodeToString(h) + "." + b64.EncodeToString(c)
	return signing + "." + j.sign(signing)
}

func TestJWTRefusesWhatItShould(t *testing.T) {
	j := JWT{Secret: []byte(strings.Repeat("k", 32))}
	user, session := uuid.New().String(), uuid.New().String()
	in := func(d time.Duration) *int64 { e := time.Now().Add(d).Unix(); return &e }
	ok := jwtClaims{Issuer: issuer, Subject: user, ID: session, Expires: in(time.Minute)}
	hs := jwtHeader{Alg: "HS256", Typ: "JWT"}

	good, _, _ := j.Issue(uuid.New(), uuid.New())
	parts := strings.Split(good, ".")
	cases := map[string]string{
		"empty":             "",
		"two parts":         parts[0] + "." + parts[1],
		"four parts":        good + ".x",
		"bad signature":     parts[0] + "." + parts[1] + "." + b64.EncodeToString([]byte("nope")),
		"another secret":    sign(JWT{Secret: []byte(strings.Repeat("z", 32))}, hs, ok),
		"alg none":          parts[0] + "." + parts[1] + ".",
		"another algorithm": sign(j, jwtHeader{Alg: "none", Typ: "JWT"}, ok),
		"expired":           sign(j, hs, jwtClaims{Issuer: issuer, Subject: user, ID: session, Expires: in(-time.Second)}),
		"no expiry":         sign(j, hs, jwtClaims{Issuer: issuer, Subject: user, ID: session}),
		"another issuer":    sign(j, hs, jwtClaims{Issuer: "other", Subject: user, ID: session, Expires: in(time.Minute)}),
		"bad subject":       sign(j, hs, jwtClaims{Issuer: issuer, Subject: "me", ID: session, Expires: in(time.Minute)}),
		"nil session":       sign(j, hs, jwtClaims{Issuer: issuer, Subject: user, ID: uuid.Nil.String(), Expires: in(time.Minute)}),
		"not json":          base64.RawURLEncoding.EncodeToString([]byte("{")) + ".e30." + j.sign(base64.RawURLEncoding.EncodeToString([]byte("{"))+".e30"),
	}
	for name, token := range cases {
		if _, _, err := j.Read(token); err != apperr.ErrUnauthorized {
			t.Errorf("%s: got %v, want unauthorized", name, err)
		}
	}
	if _, _, err := j.Read(sign(j, hs, ok)); err != nil {
		t.Errorf("a valid token was refused: %v", err)
	}
}

// A token issued by the library this replaced still reads.
func TestJWTReadsTokensFromBefore(t *testing.T) {
	j := JWT{Secret: []byte("0123456789abcdef0123456789abcdef")}
	token := "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
		"eyJpc3MiOiJhcGkiLCJzdWIiOiIxMjNlNDU2Ny1lODliLTQyZDMtYTQ1Ni00MjY2MTQxNzQwMDAiLCJleHAiOjQxMDI0NDQ4MDAsImlhdCI6MTcwMDAwMDAwMCwianRpIjoiMjIzZTQ1NjctZTg5Yi00MmQzLWE0NTYtNDI2NjE0MTc0MDAwIn0." +
		"SIGNATURE"
	// Signed here so the check is on the claim layout, not on a stored secret.
	parts := strings.Split(token, ".")
	token = parts[0] + "." + parts[1] + "." + j.sign(parts[0]+"."+parts[1])
	user, session, err := j.Read(token)
	if err != nil || user.String() != "123e4567-e89b-42d3-a456-426614174000" || session.String() != "223e4567-e89b-42d3-a456-426614174000" {
		t.Fatalf("Read: %v %v %v", user, session, err)
	}
}
