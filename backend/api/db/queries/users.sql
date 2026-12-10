-- name: CreateUser :one
insert into users (email, password_hash) values ($1, $2) returning *;

-- name: CountUsers :one
select count(*) from users;

-- name: GetUserByEmail :one
select * from users where email = $1;

-- name: GetUserByID :one
select * from users where id = $1;

-- name: CreateSession :one
insert into sessions (user_id, token_hash, expires_at) values ($1, $2, $3) returning *;

-- name: GetSessionByHash :one
select s.id, s.user_id, s.expires_at, u.email
from sessions s join users u on u.id = s.user_id
where s.token_hash = $1 and s.expires_at > now() and s.last_seen_at > now() - interval '7 days';

-- name: TouchSession :exec
update sessions set last_seen_at = now()
where id = $1 and last_seen_at < now() - interval '1 minute';

-- name: DeleteSessionByHash :exec
delete from sessions where token_hash = $1;

-- name: DeleteExpiredSessions :execrows
delete from sessions where expires_at <= now();

-- name: CreateAPIToken :one
insert into api_tokens (name, token_hash, scopes) values ($1, $2, $3) returning *;

-- name: ListAPITokens :many
select * from api_tokens
where (sqlc.narg('after_id')::bigint is null or id > sqlc.narg('after_id'))
order by id
limit $1;

-- name: RevokeAPIToken :one
update api_tokens set revoked_at = coalesce(revoked_at, now()) where id = $1 returning *;

-- name: GetAPITokenByHash :one
select * from api_tokens where token_hash = $1 and revoked_at is null;

-- name: TouchAPIToken :exec
update api_tokens set last_used_at = now()
where id = $1 and (last_used_at is null or last_used_at < now() - interval '1 minute');

-- name: UpdateUserPasswordHash :exec
update users set password_hash = $2 where id = $1;

-- name: DeleteAPITokensByNameExceptHash :exec
delete from api_tokens where name = $1 and token_hash <> $2;

-- name: UpsertAPIToken :exec
insert into api_tokens (name, token_hash, scopes) values ($1, $2, $3)
on conflict (token_hash) do update set name = excluded.name, scopes = excluded.scopes;

-- name: DeleteSessionsByUser :exec
delete from sessions where user_id = $1;
