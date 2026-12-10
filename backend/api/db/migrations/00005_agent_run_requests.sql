-- +goose Up
create table agent_run_requests (
    id bigint generated always as identity primary key,
    requested_at timestamptz not null default now(),
    claimed_at timestamptz
);
create unique index agent_run_requests_pending_idx on agent_run_requests ((true)) where claimed_at is null;

-- +goose Down
drop table agent_run_requests;
