-- name: GetProfile :one
select data from profile where singleton;

-- name: UpdateProfile :one
update profile set data = $1 where singleton returning data;

-- name: CreateAgentRun :one
insert into agent_runs (kind) values ($1) returning *;

-- name: GetAgentRun :one
select * from agent_runs where id = $1;

-- name: MarkAgentRunFinished :one
update agent_runs set
    finished_at = now(),
    status = $2,
    sources = $3,
    offers_added = coalesce(sqlc.narg('offers_added')::int, offers_added),
    summary = $4,
    error = $5
where id = $1 and finished_at is null
returning *;

-- name: ListAgentRuns :many
select * from agent_runs
where (sqlc.narg('before_id')::bigint is null or id < sqlc.narg('before_id'))
  and (sqlc.narg('kind')::agent_run_kind is null or kind = sqlc.narg('kind'))
order by id desc
limit $1;

-- name: CountApplicationsByStatus :many
select status, count(*) as total from applications group by status;

-- name: CountOffersByStatus :many
select status, count(*) as total from offers group by status;

-- name: ListNewOffersAboveThreshold :many
select * from offers
where status = 'nouvelle'
  and score >= coalesce((select (data->>'score_min_notification')::int from profile where singleton), 80)
order by score desc, id desc
limit $1;

-- name: ListDueFollowups :many
select * from applications
where next_action_on <= sqlc.arg('today')::date and status not in ('refus', 'sans_reponse')
order by next_action_on, id
limit sqlc.arg('max_rows');
