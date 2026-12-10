-- name: ListSources :many
select * from sources
where sqlc.narg('enabled')::boolean is null or enabled = sqlc.narg('enabled')
order by position, id;

-- name: CreateSource :one
insert into sources (slug, name, url, enabled, notes, position)
values ($1, $2, $3, coalesce(sqlc.narg('enabled')::boolean, true), $4, (select coalesce(max(position), 0) + 1 from sources))
returning *;

-- name: UpdateSource :one
update sources set
    name = coalesce(sqlc.narg('name')::text, name),
    url = case when sqlc.narg('url')::text is null then url else nullif(sqlc.narg('url')::text, '') end,
    notes = case when sqlc.narg('notes')::text is null then notes else nullif(sqlc.narg('notes')::text, '') end,
    enabled = coalesce(sqlc.narg('enabled')::boolean, enabled),
    position = coalesce(sqlc.narg('position')::int, position)
where id = sqlc.arg('id')
returning *;

-- name: DeleteSource :execrows
delete from sources where id = $1;
