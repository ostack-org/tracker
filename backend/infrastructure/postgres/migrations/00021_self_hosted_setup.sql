-- Forward-only. A self-hosted install is set up from a welcome screen, people
-- join through a shareable invite link instead of an email, and an
-- organization can show its logo. Both tables belong to identity: like
-- organization_invites, only app_identity reads them, so the tenant role never
-- sees a link's hash.
-- +goose Up
CREATE TABLE organization_invite_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin','member','guest')),
  token_hash TEXT NOT NULL UNIQUE,
  created_by_id UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);
-- At most one live link per organization; making a new one revokes the old.
CREATE UNIQUE INDEX organization_invite_links_live_uq
  ON organization_invite_links (organization_id) WHERE revoked_at IS NULL;

-- Small raster images kept in the database, so a backup holds them. They are
-- served by their SHA-256, which names nothing about the organization.
CREATE TABLE organization_logos (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp','image/gif')),
  data BYTEA NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX organization_logos_sha_idx ON organization_logos (sha256);

ALTER TABLE organization_invite_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_logos ENABLE ROW LEVEL SECURITY;
CREATE POLICY identity ON organization_invite_links TO app_identity USING (true) WITH CHECK (true);
CREATE POLICY identity ON organization_logos TO app_identity USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE ON organization_invite_links TO app_identity;
GRANT SELECT, INSERT, UPDATE, DELETE ON organization_logos TO app_identity;
