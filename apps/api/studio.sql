-- Separate schema for the integrated web app. No legacy migration is run against an existing store.
DO $bootstrap$
BEGIN
 IF to_regnamespace('studio') IS NULL THEN
   CREATE SCHEMA studio;
 END IF;
END
$bootstrap$;
SET search_path=studio;
CREATE TABLE IF NOT EXISTS members(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE, password_hash text NOT NULL,
 role text NOT NULL CHECK(role IN ('merchant','buyer','admin')), name text NOT NULL,
 profile jsonb NOT NULL DEFAULT '{}', identity text NOT NULL DEFAULT '未提交',
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions(
 digest text PRIMARY KEY, member uuid NOT NULL REFERENCES members, expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS assets(
 id text PRIMARY KEY, owner uuid NOT NULL REFERENCES members, name text NOT NULL, mime text NOT NULL,
 bytes bytea NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE assets ADD COLUMN IF NOT EXISTS private_delivery boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS products(
 id text PRIMARY KEY, owner uuid NOT NULL REFERENCES members, doc jsonb NOT NULL,
 blocked boolean NOT NULL DEFAULT false, revision integer NOT NULL DEFAULT 1, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sites(
 id text PRIMARY KEY,owner uuid NOT NULL REFERENCES members,draft jsonb NOT NULL,
 live boolean NOT NULL DEFAULT false, blocked boolean NOT NULL DEFAULT false,
 listing text NOT NULL DEFAULT '未申请',revision integer NOT NULL DEFAULT 1,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS releases(
 site text REFERENCES sites,revision integer NOT NULL,content jsonb NOT NULL,products text[] NOT NULL,images text[] NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(site,revision)
);
CREATE OR REPLACE VIEW current_releases AS
SELECT DISTINCT ON (r.site) r.* FROM releases r JOIN sites s ON s.id=r.site
WHERE s.live AND NOT s.blocked ORDER BY r.site,r.revision DESC;
CREATE TABLE IF NOT EXISTS purchases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),shop text NOT NULL REFERENCES sites,owner uuid NOT NULL REFERENCES members,
 customer uuid NOT NULL REFERENCES members, item jsonb NOT NULL, state text NOT NULL,
 request_id text NOT NULL,reason text, delivery text, created timestamptz NOT NULL DEFAULT now(),
 UNIQUE(customer,request_id)
);
CREATE TABLE IF NOT EXISTS sandbox_entries(
 purchase uuid REFERENCES purchases,kind text NOT NULL CHECK(kind IN ('payment','refund')),
 currency text NOT NULL, minor bigint NOT NULL,created timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(purchase,kind)
);
CREATE TABLE IF NOT EXISTS posts(
 id text PRIMARY KEY, owner uuid NOT NULL REFERENCES members,doc jsonb NOT NULL, due timestamptz, revision integer NOT NULL DEFAULT 1,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),post text NOT NULL REFERENCES posts ON DELETE CASCADE, account text NOT NULL,
 state text NOT NULL DEFAULT 'QUEUED',due timestamptz NOT NULL, attempt int NOT NULL DEFAULT 0, detail text, result bytea, mime text,
 UNIQUE(post,account)
);
CREATE INDEX IF NOT EXISTS scheduled ON jobs(due) WHERE state IN ('QUEUED','RETRY_WAIT');
CREATE TABLE IF NOT EXISTS visits(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, site text NOT NULL REFERENCES sites,job uuid,
 visited timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS messages(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),site text NOT NULL REFERENCES sites,customer uuid NOT NULL REFERENCES members,
 author uuid NOT NULL REFERENCES members, body text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor uuid NOT NULL REFERENCES members,action text NOT NULL,
 target text NOT NULL,created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_owner ON products(owner);
CREATE INDEX IF NOT EXISTS site_owner ON sites(owner);
CREATE INDEX IF NOT EXISTS purchase_owner ON purchases(owner);
CREATE INDEX IF NOT EXISTS purchase_customer ON purchases(customer);
CREATE INDEX IF NOT EXISTS asset_owner ON assets(owner);
CREATE INDEX IF NOT EXISTS visits_site ON visits(site,visited);
ALTER TABLE sandbox_entries ADD COLUMN IF NOT EXISTS reference text;
CREATE UNIQUE INDEX IF NOT EXISTS sandbox_receipt ON sandbox_entries(reference);
-- The source is historical. Updating a campaign cannot change a previous sale.
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS source_job uuid;
CREATE INDEX IF NOT EXISTS purchase_source ON purchases(owner,source_job,created);
