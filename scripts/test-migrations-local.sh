#!/usr/bin/env bash
# Test migrations locally on PostgreSQL without Docker
# Requires: postgresql-16, postgresql-16-cron
# Configure: shared_preload_libraries='pg_cron' and cron.database_name='earthhitta_test'

set -euo pipefail

DB_NAME="earthhitta_test"
DB_USER="postgres"

echo "==> Creating test database: $DB_NAME"
sudo -u postgres psql -c "DROP DATABASE IF EXISTS $DB_NAME;" 2>/dev/null || true
sudo -u postgres psql -c "CREATE DATABASE $DB_NAME;"

echo "==> Creating Supabase scaffolding (roles, schemas, stubs)..."
sudo -u postgres psql -d "$DB_NAME" <<'EOF'
-- Roles
CREATE ROLE anon NOLOGIN NOINHERIT;
CREATE ROLE authenticated NOLOGIN NOINHERIT;
CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
CREATE ROLE authenticator NOINHERIT LOGIN PASSWORD 'test';
GRANT anon TO authenticator;
GRANT authenticated TO authenticator;
GRANT service_role TO authenticator;

-- Schemas
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS storage;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS vault;

-- Grant usage
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA vault TO postgres;

-- Minimal auth.users table
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  encrypted_password text,
  email_confirmed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Auth helper functions (stubs)
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION auth.role() RETURNS text AS $$
  SELECT nullif(current_setting('request.jwt.claim.role', true), '')::text;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb AS $$
  SELECT nullif(current_setting('request.jwt.claims', true), '')::jsonb;
$$ LANGUAGE sql STABLE;

-- Vault stub (matches Supabase Vault schema)
-- On hosted Supabase, vault.decrypted_secrets is a VIEW (not a function)
CREATE TABLE IF NOT EXISTS vault.secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  description text NOT NULL DEFAULT '',
  secret text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- View matching Supabase Vault's vault.decrypted_secrets interface
-- Columns: id, name, description, decrypted_secret (and others)
CREATE OR REPLACE VIEW vault.decrypted_secrets AS
SELECT id, name, description, secret as decrypted_secret, created_at
FROM vault.secrets;

-- Function to create secrets (matches Supabase signature: secret, name, description)
CREATE OR REPLACE FUNCTION vault.create_secret(p_secret text, p_name text, p_description text DEFAULT '')
RETURNS uuid AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO vault.secrets (name, description, secret)
  VALUES (p_name, p_description, p_secret)
  ON CONFLICT (name) DO UPDATE SET secret = EXCLUDED.secret, description = EXCLUDED.description
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$ LANGUAGE plpgsql;

-- pg_net stub (since pg_net extension may not be available locally)
-- Create schema and function so migration's "create extension if not exists pg_net" is the only difference
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS net;
GRANT USAGE ON SCHEMA net TO postgres;

CREATE TABLE IF NOT EXISTS net._http_response (
  id bigserial PRIMARY KEY,
  status_code integer,
  content jsonb,
  created timestamptz DEFAULT now()
);

CREATE OR REPLACE FUNCTION net.http_post(
  url text,
  headers jsonb DEFAULT '{}'::jsonb,
  body jsonb DEFAULT '{}'::jsonb,
  timeout_milliseconds integer DEFAULT 30000
) RETURNS bigint AS $$
DECLARE
  v_id bigint;
BEGIN
  -- Stub: just log the attempt (pg_net not available on bare PostgreSQL)
  INSERT INTO net._http_response (status_code, content)
  VALUES (200, jsonb_build_object(
    'url', url,
    'headers', headers,
    'body', body,
    'timeout_ms', timeout_milliseconds,
    'note', 'STUB: pg_net extension not installed, would have called this URL'
  ))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION net.http_post IS 'Stub for pg_net.http_post - logs calls instead of making HTTP requests';

EOF

echo "==> Scaffolding complete"
echo "==> Database: $DB_NAME"
echo "==> Run migrations: psql -U postgres -d $DB_NAME -f supabase/migrations/<file>.sql"
echo ""
echo "==> To create Vault secrets for testing:"
echo "    sudo -u postgres psql -d $DB_NAME -c \"SELECT vault.create_secret('https://earthhitta.vercel.app', 'earthhitta_site_url', 'Production site URL');\""
echo "    sudo -u postgres psql -d $DB_NAME -c \"SELECT vault.create_secret('test-cron-secret', 'earthhitta_cron_secret', 'Bearer token for cron jobs');\""
