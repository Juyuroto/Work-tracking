-- name: InsertAgentRunRequest :one
insert into agent_run_requests default values
on conflict do nothing
returning *;

-- name: GetPendingAgentRunRequest :one
select * from agent_run_requests where claimed_at is null;

-- name: GetLatestAgentRunRequest :one
select * from agent_run_requests order by id desc limit 1;

-- name: ClaimAgentRunRequest :one
update agent_run_requests set claimed_at = now()
where id = (select id from agent_run_requests where claimed_at is null order by id limit 1 for update skip locked)
returning *;
