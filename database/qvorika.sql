BEGIN;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
CREATE SCHEMA IF NOT EXISTS qvorika;
REVOKE ALL ON SCHEMA qvorika FROM PUBLIC;
SET search_path TO qvorika, extensions, public;

CREATE TABLE IF NOT EXISTS users (
    id text PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, password text NOT NULL,
    created bigint NOT NULL, registration_consent text, email_verified bigint, email_required boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS sessions (
    digest text PRIMARY KEY, owner text NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_owner ON sessions(owner);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
CREATE TABLE IF NOT EXISTS forms (
    id text PRIMARY KEY, owner text REFERENCES users(id), slug text UNIQUE NOT NULL,
    state text NOT NULL CHECK (state IN ('draft','published','closed')),
    content text NOT NULL, revision integer NOT NULL DEFAULT 1, created bigint NOT NULL,
    updated bigint NOT NULL, published bigint,
    visibility text NOT NULL CHECK (visibility IN ('private','public')),
    show_results boolean NOT NULL DEFAULT true, invitation_code text,
    moderated_at bigint, moderation_reason text, search_vector vector(384)
);
CREATE INDEX IF NOT EXISTS forms_owner ON forms(owner, updated DESC);
CREATE TABLE IF NOT EXISTS attempts (
    id text PRIMARY KEY, form text NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
    guest text NOT NULL, revision integer NOT NULL, started bigint NOT NULL, deadline bigint,
    view text NOT NULL, answers text NOT NULL DEFAULT '{}', result text, submitted bigint,
    draft_version bigint NOT NULL DEFAULT 0, auto_submit boolean NOT NULL DEFAULT false,
    invitation_code text, first_name text, last_name text, was_anonymous boolean NOT NULL DEFAULT true, entry_code text
);
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS entry_code text;
CREATE INDEX IF NOT EXISTS attempts_guest ON attempts(form, guest, started DESC);
CREATE INDEX IF NOT EXISTS attempts_results ON attempts(form, submitted) WHERE submitted IS NOT NULL;
CREATE TABLE IF NOT EXISTS form_codes (
    form text NOT NULL REFERENCES forms(id) ON DELETE CASCADE, code text NOT NULL, label text NOT NULL,
    PRIMARY KEY (form, code)
);
CREATE TABLE IF NOT EXISTS account_tokens (
    digest text PRIMARY KEY, owner text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose text NOT NULL CHECK (purpose IN ('verify','reset')), expires bigint NOT NULL, UNIQUE(owner,purpose)
);
CREATE TABLE IF NOT EXISTS rate_limits (id text PRIMARY KEY, hits integer NOT NULL, expires bigint NOT NULL);
CREATE INDEX IF NOT EXISTS rate_expiry ON rate_limits(expires);
CREATE TABLE IF NOT EXISTS feedback_messages (
    id text PRIMARY KEY, message text NOT NULL, contact text, created bigint NOT NULL,
    reported_form text, category text, reviewed_at bigint
);
ALTER TABLE feedback_messages ALTER COLUMN contact DROP NOT NULL;
ALTER TABLE feedback_messages DROP CONSTRAINT IF EXISTS feedback_messages_reported_form_fkey;
DROP INDEX IF EXISTS one_appeal;
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_appeal ON feedback_messages(reported_form)
    WHERE category='appeal' AND reviewed_at IS NULL;
CREATE TABLE IF NOT EXISTS staff_actions (
    id text PRIMARY KEY, actor text NOT NULL, ticket text NOT NULL,
    action text NOT NULL, reason text, created bigint NOT NULL
);
ALTER TABLE staff_actions DROP CONSTRAINT IF EXISTS staff_actions_actor_fkey;
ALTER TABLE staff_actions DROP CONSTRAINT IF EXISTS staff_actions_ticket_fkey;
CREATE TABLE IF NOT EXISTS ai_events (
    route text NOT NULL, model text NOT NULL, outcome text NOT NULL, hour bigint NOT NULL,
    hits integer NOT NULL, last_seen bigint NOT NULL, PRIMARY KEY(route,model,outcome,hour)
);

-- Built-in sample with no owner or responses.
INSERT INTO qvorika.forms (id, slug, state, content, created, updated, published, visibility, search_vector)
VALUES ('00000000-0000-4000-8000-000000000001', 'demo', 'published', '{"opensAt":null,"attemptLimit":0,"shuffleQuestions":false,"shuffleOptions":false,"title":"Космос за 3 вопроса","type":"test","duration":180,"isAnonymous":true,"training":true,"cover":"","questions":[{"id":"aa4d2307-0885-4a20-802b-f58a40f8f4bc","kind":"single","text":"Какая планета ближе всего к Солнцу?","items":[{"id":"0953e083-c849-4e3f-9065-c790ba3bf8ab","text":"Венера"},{"id":"1cd090b6-c69e-4966-a018-3ca12b1026be","text":"Меркурий"},{"id":"a3b30613-0629-4c8f-874e-eeafcb1431c9","text":"Марс"}],"pairs":[],"image":"","points":1,"required":false,"partial":false,"correct":"1cd090b6-c69e-4966-a018-3ca12b1026be","explanation":"Меркурий — первая планета от Солнца."},{"id":"6c2532d2-0628-429e-a885-751fff698b41","kind":"order","text":"Расположите планеты по удалению от Солнца","items":[{"id":"b2bce2b0-5dde-4e86-bbd7-d72edec85897","text":"Меркурий"},{"id":"5b7577a0-4f2b-44a7-8d58-e1c5795f48a3","text":"Венера"},{"id":"0d032d8a-9729-4e40-816b-bd17f6b0fd33","text":"Земля"},{"id":"1e4754a7-39e2-470d-b6ed-8424f967c37a","text":"Марс"}],"pairs":[],"image":"","points":2,"required":false,"partial":false,"correct":"","explanation":"Первые четыре планеты идут в порядке: Меркурий, Венера, Земля, Марс."},{"id":"a1eaa071-60d2-4c9d-bc63-e5d370b5bc67","kind":"match","text":"Сопоставьте объекты и их описания","items":[{"id":"8a00ddda-b880-4040-b28a-c4415a91f8f8","text":"Солнце"},{"id":"0f544fd7-947b-4139-bab9-8e4ee1fb7029","text":"Земля"},{"id":"bd4ccca8-c501-4ba3-9527-3a03ec41e91b","text":"Луна"}],"pairs":[{"id":"795fee58-1df1-4cd3-a41d-9ecae45f4747","text":"Звезда"},{"id":"54e1e447-4998-4641-8f09-adcefb9063dd","text":"Планета"},{"id":"c254cec3-7189-4146-a661-319c329770f9","text":"Спутник"}],"image":"","points":3,"required":false,"partial":false,"correct":"","explanation":"Солнце — звезда, Земля — планета, Луна — естественный спутник Земли."}]}',
        1767225600000, 1767225600000, 1767225600000, 'public', '[0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.2182179,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.0,0.2182179,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2182179,0.2182179,0.0]'::extensions.vector)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
