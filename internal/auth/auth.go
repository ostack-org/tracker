// Package auth handles identity: users, sessions, organizations, invites and API tokens.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net/mail"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"app/internal/store"
)

const (
	accessTTL  = 15 * time.Minute
	sessionTTL = 30 * 24 * time.Hour
	inviteTTL  = 7 * 24 * time.Hour
	issuer     = "api"
	apiPrefix  = "pat_" // personal access token; recognisable to secret scanners
)

// Scopes an API token may carry. Identity management always needs a login session.
var Scopes = []string{
	"org:read", "projects:read", "projects:write", "issues:read", "issues:write",
	"memory:read", "memory:write", "chat:use",
}

var (
	ErrUnauthorized = errors.New("invalid or expired credentials")
	ErrForbidden    = errors.New("not allowed")
	ErrNotFound     = errors.New("not found")
	ErrConflict     = errors.New("already exists")
)

// InvalidError is a validation message safe to show to the caller.
type InvalidError string

func (e InvalidError) Error() string { return string(e) }

// Principal is an authenticated caller.
type Principal struct {
	UserID    uuid.UUID
	SessionID uuid.UUID // zero for API tokens
	TokenOrg  string    // subdomain an API token is bound to
	Scopes    []string
}

func (p Principal) IsSession() bool { return p.SessionID != uuid.Nil }

func (p Principal) Can(scope string) bool {
	return p.IsSession() || slices.Contains(p.Scopes, scope)
}

// Member is a principal acting inside an organization.
type Member struct {
	Principal
	OrgID uuid.UUID
	Role  string
}

func (m Member) IsAdmin() bool { return m.Role == "owner" || m.Role == "admin" }

type Tokens struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int    `json:"expires_in"`
}

type Service struct {
	pool      *pgxpool.Pool
	q         *store.Queries
	secret    []byte
	open      bool
	dummyHash []byte
}

func New(pool *pgxpool.Pool, secret []byte, allowRegistration bool) (*Service, error) {
	// Compared when a login email is unknown, so response time does not reveal it.
	dummy, err := bcrypt.GenerateFromPassword([]byte(rand.Text()), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	return &Service{pool: pool, q: store.New(pool), secret: secret, open: allowRegistration, dummyHash: dummy}, nil
}

// Register creates a user. With open registration off, it needs an invite for that email.
func (s *Service) Register(ctx context.Context, email, password, name, inviteToken string) (uuid.UUID, error) {
	email, err := cleanEmail(email)
	if err != nil {
		return uuid.Nil, err
	}
	name = strings.TrimSpace(name)
	if name == "" {
		return uuid.Nil, InvalidError("display_name is required")
	}
	if len(password) < 12 || len(password) > 72 { // 72 bytes is bcrypt's limit
		return uuid.Nil, InvalidError("password must be 12 to 72 bytes")
	}
	if !s.open && inviteToken == "" {
		return uuid.Nil, ErrForbidden
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return uuid.Nil, err
	}
	var id uuid.UUID
	err = pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		h := string(hash)
		id, err = q.CreateUser(ctx, store.CreateUserParams{Kind: "human", Email: &email, DisplayName: name, PasswordHash: &h})
		if err != nil {
			return dbErr(err)
		}
		if inviteToken == "" {
			return nil
		}
		_, err = acceptInvite(ctx, q, id, email, inviteToken)
		return err
	})
	return id, err
}

func (s *Service) Login(ctx context.Context, email, password string) (Tokens, error) {
	u, err := s.q.GetLoginUser(ctx, strings.TrimSpace(email))
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return Tokens{}, err
	}
	hash := s.dummyHash
	if err == nil && u.PasswordHash != nil {
		hash = []byte(*u.PasswordHash)
	}
	if bcrypt.CompareHashAndPassword(hash, []byte(password)) != nil || err != nil || u.PasswordHash == nil {
		return Tokens{}, ErrUnauthorized
	}
	refresh := rand.Text() + rand.Text()
	sid, err := s.q.CreateSession(ctx, store.CreateSessionParams{
		UserID: u.ID, RefreshTokenHash: hashToken(refresh), ExpiresAt: time.Now().Add(sessionTTL)})
	if err != nil {
		return Tokens{}, err
	}
	return s.issue(u.ID, sid, refresh)
}

// Refresh rotates the refresh token. Replaying the previous one revokes the session.
func (s *Service) Refresh(ctx context.Context, token string) (Tokens, error) {
	next := rand.Text() + rand.Text()
	row, err := s.q.RotateSession(ctx, store.RotateSessionParams{OldHash: hashToken(token), NewHash: hashToken(next)})
	if errors.Is(err, pgx.ErrNoRows) {
		if _, err := s.q.RevokeReplayedSession(ctx, ptr(hashToken(token))); err != nil {
			return Tokens{}, err
		}
		return Tokens{}, ErrUnauthorized
	}
	if err != nil {
		return Tokens{}, err
	}
	return s.issue(row.UserID, row.ID, next)
}

func (s *Service) Logout(ctx context.Context, p Principal) error {
	return s.q.RevokeSession(ctx, p.SessionID)
}

// Authenticate accepts an access JWT or an API token. Both are checked against
// the database, so revocation is immediate.
func (s *Service) Authenticate(ctx context.Context, bearer string) (Principal, error) {
	if strings.HasPrefix(bearer, apiPrefix) {
		t, err := s.q.UseAPIToken(ctx, hashToken(bearer))
		if errors.Is(err, pgx.ErrNoRows) {
			return Principal{}, ErrUnauthorized
		}
		return Principal{UserID: t.UserID, TokenOrg: t.Subdomain, Scopes: t.Scopes}, err
	}
	var c jwt.RegisteredClaims
	_, err := jwt.ParseWithClaims(bearer, &c, func(*jwt.Token) (any, error) { return s.secret, nil },
		jwt.WithValidMethods([]string{"HS256"}), jwt.WithIssuer(issuer), jwt.WithExpirationRequired())
	if err != nil {
		return Principal{}, ErrUnauthorized
	}
	uid, err1 := uuid.Parse(c.Subject)
	sid, err2 := uuid.Parse(c.ID)
	if err1 != nil || err2 != nil || sid == uuid.Nil {
		return Principal{}, ErrUnauthorized
	}
	ok, err := s.q.SessionActive(ctx, store.SessionActiveParams{ID: sid, UserID: uid})
	if err != nil {
		return Principal{}, err
	}
	if !ok {
		return Principal{}, ErrUnauthorized
	}
	return Principal{UserID: uid, SessionID: sid}, nil
}

// Member resolves the caller's membership. Non-members cannot tell whether the organization exists.
func (s *Service) Member(ctx context.Context, p Principal, subdomain string) (Member, error) {
	if !p.IsSession() && p.TokenOrg != subdomain {
		return Member{}, ErrNotFound
	}
	m, err := s.q.GetMembership(ctx, store.GetMembershipParams{Subdomain: subdomain, UserID: p.UserID})
	if err != nil {
		return Member{}, dbErr(err)
	}
	return Member{Principal: p, OrgID: m.OrganizationID, Role: m.Role}, nil
}

func (s *Service) Profile(ctx context.Context, p Principal) (store.GetUserProfileRow, []store.ListUserOrganizationsRow, error) {
	u, err := s.q.GetUserProfile(ctx, p.UserID)
	if err != nil {
		return u, nil, dbErr(err)
	}
	orgs, err := s.q.ListUserOrganizations(ctx, p.UserID)
	if !p.IsSession() {
		orgs = slices.DeleteFunc(orgs, func(o store.ListUserOrganizationsRow) bool { return o.Subdomain != p.TokenOrg })
	}
	return u, orgs, err
}

var subdomainRE = regexp.MustCompile(`^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$`)

func (s *Service) CreateOrganization(ctx context.Context, p Principal, subdomain, name string) error {
	name = strings.TrimSpace(name)
	if !subdomainRE.MatchString(subdomain) || name == "" {
		return InvalidError("name and a lowercase DNS-safe subdomain are required")
	}
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		id, err := q.CreateOrganization(ctx, store.CreateOrganizationParams{Subdomain: subdomain, Name: name})
		if err != nil {
			return dbErr(err)
		}
		return q.AddMember(ctx, store.AddMemberParams{OrganizationID: id, UserID: p.UserID, Role: "owner"})
	})
}

// Invite returns the token once; the caller delivers it.
func (s *Service) Invite(ctx context.Context, m Member, email, role string) (string, error) {
	if !m.IsAdmin() || (role == "owner" && m.Role != "owner") {
		return "", ErrForbidden
	}
	if !slices.Contains([]string{"owner", "admin", "member", "guest"}, role) {
		return "", InvalidError("role must be owner, admin, member or guest")
	}
	email, err := cleanEmail(email)
	if err != nil {
		return "", err
	}
	token := rand.Text() + rand.Text()
	_, err = s.q.CreateInvite(ctx, store.CreateInviteParams{OrganizationID: m.OrgID, Email: email, Role: role,
		TokenHash: hashToken(token), InvitedByID: m.UserID, ExpiresAt: time.Now().Add(inviteTTL)})
	return token, err
}

func (s *Service) AcceptInvite(ctx context.Context, p Principal, token string) (string, error) {
	var sub string
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		u, err := q.GetUserProfile(ctx, p.UserID)
		if err != nil {
			return dbErr(err)
		}
		if u.Email == nil {
			return ErrForbidden
		}
		sub, err = acceptInvite(ctx, q, p.UserID, *u.Email, token)
		return err
	})
	return sub, err
}

func acceptInvite(ctx context.Context, q *store.Queries, user uuid.UUID, email, token string) (string, error) {
	inv, err := q.GetOpenInvite(ctx, hashToken(token))
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !strings.EqualFold(inv.Email, email)) {
		return "", ErrForbidden
	}
	if err != nil {
		return "", err
	}
	if err := q.AddMember(ctx, store.AddMemberParams{OrganizationID: inv.OrganizationID, UserID: user, Role: inv.Role}); err != nil {
		return "", dbErr(err)
	}
	return inv.Subdomain, q.MarkInviteAccepted(ctx, inv.ID)
}

func (s *Service) CreateAgent(ctx context.Context, m Member, name, runtime string) (uuid.UUID, error) {
	if !m.IsAdmin() {
		return uuid.Nil, ErrForbidden
	}
	name = strings.TrimSpace(name)
	if name == "" || !slices.Contains([]string{"claude_code", "opencode", "builtin_chat"}, runtime) {
		return uuid.Nil, InvalidError("name and a runtime of claude_code, opencode or builtin_chat are required")
	}
	var id uuid.UUID
	err := pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		q := s.q.WithTx(tx)
		if err := q.SetTenant(ctx, store.SetTenantParams{OrganizationID: m.OrgID.String(), UserID: m.UserID.String()}); err != nil {
			return err
		}
		uid, err := q.CreateUser(ctx, store.CreateUserParams{Kind: "agent", DisplayName: name})
		if err != nil {
			return err
		}
		if err := q.AddMember(ctx, store.AddMemberParams{OrganizationID: m.OrgID, UserID: uid, Role: "agent"}); err != nil {
			return err
		}
		id, err = q.CreateAgent(ctx, store.CreateAgentParams{OrganizationID: m.OrgID, UserID: uid, Runtime: runtime})
		return err
	})
	return id, err
}

// CreateAPIToken makes a token for the caller or, for admins, for an agent.
func (s *Service) CreateAPIToken(ctx context.Context, m Member, name string, scopes []string, agent *uuid.UUID, days int) (uuid.UUID, string, error) {
	if strings.TrimSpace(name) == "" || len(scopes) == 0 || days < 1 || days > 365 {
		return uuid.Nil, "", InvalidError("name, at least one scope and expires_in_days (1-365) are required")
	}
	for _, sc := range scopes {
		if !slices.Contains(Scopes, sc) {
			return uuid.Nil, "", InvalidError("unknown scope; valid: " + strings.Join(Scopes, ", "))
		}
	}
	user := m.UserID
	if agent != nil {
		if !m.IsAdmin() {
			return uuid.Nil, "", ErrForbidden
		}
		var err error
		if user, err = s.q.GetAgentUser(ctx, store.GetAgentUserParams{ID: *agent, OrganizationID: m.OrgID}); err != nil {
			return uuid.Nil, "", dbErr(err)
		}
	}
	raw := make([]byte, 32)
	rand.Read(raw)
	token := apiPrefix + base64.RawURLEncoding.EncodeToString(raw)
	id, err := s.q.CreateAPIToken(ctx, store.CreateAPITokenParams{OrganizationID: m.OrgID, UserID: user, Name: name,
		TokenHash: hashToken(token), Scopes: scopes, ExpiresAt: ptr(time.Now().AddDate(0, 0, days))})
	return id, token, err
}

func (s *Service) ListAPITokens(ctx context.Context, m Member) ([]store.ListAPITokensRow, error) {
	return s.q.ListAPITokens(ctx, store.ListAPITokensParams{OrganizationID: m.OrgID, UserID: m.UserID, IsAdmin: m.IsAdmin()})
}

func (s *Service) RevokeAPIToken(ctx context.Context, m Member, id uuid.UUID) error {
	n, err := s.q.RevokeAPIToken(ctx, store.RevokeAPITokenParams{ID: id, OrganizationID: m.OrgID, UserID: m.UserID, IsAdmin: m.IsAdmin()})
	if err == nil && n == 0 {
		return ErrNotFound
	}
	return err
}

func (s *Service) issue(user, session uuid.UUID, refresh string) (Tokens, error) {
	now := time.Now()
	access, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.RegisteredClaims{
		Issuer: issuer, Subject: user.String(), ID: session.String(),
		IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(accessTTL)),
	}).SignedString(s.secret)
	return Tokens{access, refresh, int(accessTTL.Seconds())}, err
}

// Tokens are high-entropy random values, so a plain SHA-256 is sufficient.
func hashToken(t string) string {
	sum := sha256.Sum256([]byte(t))
	return hex.EncodeToString(sum[:])
}

func cleanEmail(e string) (string, error) {
	e = strings.ToLower(strings.TrimSpace(e))
	if a, err := mail.ParseAddress(e); err != nil || a.Address != e {
		return "", InvalidError("a valid email is required")
	}
	return e, nil
}

func dbErr(err error) error {
	var pg *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return ErrNotFound
	case errors.As(err, &pg) && pg.Code == "23505":
		return ErrConflict
	}
	return err
}

func ptr[T any](v T) *T { return &v }
