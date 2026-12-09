-- +goose Up
create extension if not exists pg_trgm;
create extension if not exists citext;

-- +goose StatementBegin
create function set_updated_at() returns trigger
language plpgsql as $$
begin
    if new is not distinct from old then
        return new;
    end if;
    new.updated_at = now();
    return new;
end;
$$;
-- +goose StatementEnd

create function like_escape(s text) returns text
language sql immutable parallel safe
return replace(replace(replace(s, '\', '\\'), '%', '\%'), '_', '\_');

create type application_kind as enum ('stage', 'alternance', 'cdi', 'cdd', 'autre');
create type application_status as enum ('a_postuler', 'envoyee', 'relancee', 'entretien', 'offre', 'refus', 'sans_reponse');
create type interaction_kind as enum ('mail', 'appel', 'entretien', 'salon', 'autre');
create type offer_kind as enum ('stage', 'alternance');
create type offer_remote as enum ('non', 'partiel', 'total');
create type offer_status as enum ('nouvelle', 'retenue', 'ecartee', 'expiree');
create type agent_run_kind as enum ('matin', 'midi', 'soir', 'manuel');
create type agent_run_status as enum ('ok', 'partiel', 'erreur');

create table users (
    id bigint generated always as identity primary key,
    email citext not null unique,
    password_hash text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index users_single on users ((true));

create table sessions (
    id bigint generated always as identity primary key,
    user_id bigint not null references users (id) on delete cascade,
    token_hash bytea not null unique,
    expires_at timestamptz not null,
    last_seen_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index sessions_user_id_idx on sessions (user_id);
create index sessions_expires_at_idx on sessions (expires_at);

create table api_tokens (
    id bigint generated always as identity primary key,
    name text not null,
    token_hash bytea not null unique,
    scopes text[] not null default '{}',
    last_used_at timestamptz,
    revoked_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table companies (
    id bigint generated always as identity primary key,
    name citext not null unique,
    sector text,
    city text,
    website text,
    size text,
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table contacts (
    id bigint generated always as identity primary key,
    company_id bigint references companies (id) on delete set null,
    name text not null,
    role text,
    email text,
    phone text,
    linkedin text,
    source text,
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index contacts_company_id_idx on contacts (company_id);

create table offers (
    id bigint generated always as identity primary key,
    url text not null unique,
    fingerprint text not null unique,
    title text not null,
    company_name text not null,
    city text,
    remote offer_remote,
    kind offer_kind not null,
    source text not null,
    published_on date,
    start_on date,
    duration_months int check (duration_months >= 0),
    description text,
    tech text[] not null default '{}',
    score int check (score between 0 and 100),
    score_reason text,
    status offer_status not null default 'nouvelle',
    discard_reason text,
    found_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index offers_title_trgm_idx on offers using gin (title gin_trgm_ops);
create index offers_company_name_trgm_idx on offers using gin (company_name gin_trgm_ops);
create index offers_status_score_idx on offers (status, score desc);
create index offers_updated_at_idx on offers (updated_at desc, id desc);

create table applications (
    id bigint generated always as identity primary key,
    company_id bigint not null references companies (id) on delete cascade,
    offer_id bigint references offers (id) on delete set null,
    title text not null,
    kind application_kind not null,
    url text,
    status application_status not null default 'a_postuler',
    applied_on date,
    next_action text,
    next_action_on date,
    cv_version text,
    cover_letter text,
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index applications_company_id_idx on applications (company_id);
create index applications_offer_id_idx on applications (offer_id);
create index applications_status_idx on applications (status);
create index applications_next_action_on_idx on applications (next_action_on) where next_action_on is not null;

create table interactions (
    id bigint generated always as identity primary key,
    application_id bigint not null references applications (id) on delete cascade,
    contact_id bigint references contacts (id) on delete set null,
    happened_on date not null,
    kind interaction_kind not null,
    summary text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index interactions_application_id_idx on interactions (application_id);
create index interactions_contact_id_idx on interactions (contact_id);

create table agent_runs (
    id bigint generated always as identity primary key,
    kind agent_run_kind not null,
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    status agent_run_status,
    sources jsonb,
    offers_added int not null default 0 check (offers_added >= 0),
    summary text,
    error text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table profile (
    id bigint generated always as identity primary key,
    singleton boolean not null default true unique check (singleton),
    data jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create trigger users_updated_at before update on users for each row execute function set_updated_at();
create trigger sessions_updated_at before update on sessions for each row execute function set_updated_at();
create trigger api_tokens_updated_at before update on api_tokens for each row execute function set_updated_at();
create trigger companies_updated_at before update on companies for each row execute function set_updated_at();
create trigger contacts_updated_at before update on contacts for each row execute function set_updated_at();
create trigger offers_updated_at before update on offers for each row execute function set_updated_at();
create trigger applications_updated_at before update on applications for each row execute function set_updated_at();
create trigger interactions_updated_at before update on interactions for each row execute function set_updated_at();
create trigger agent_runs_updated_at before update on agent_runs for each row execute function set_updated_at();
create trigger profile_updated_at before update on profile for each row execute function set_updated_at();

-- +goose Down
drop table profile, agent_runs, interactions, applications, offers, contacts, companies, api_tokens, sessions, users;
drop function like_escape(text);
drop function set_updated_at();
drop type agent_run_status, agent_run_kind, offer_status, offer_remote, offer_kind, interaction_kind, application_status, application_kind;
