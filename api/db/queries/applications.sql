-- name: CreateApplication :one
insert into applications (company_id, offer_id, title, kind, url, status, applied_on, next_action, next_action_on, cv_version, cover_letter, notes)
values ($1, $2, $3, $4, $5, coalesce(sqlc.narg('status')::application_status, 'a_postuler'), $6, $7, $8, $9, $10, $11)
returning *;

-- name: GetApplication :one
select * from applications where id = $1;

-- name: ListApplications :many
select * from applications
where (sqlc.narg('after_id')::bigint is null or id > sqlc.narg('after_id'))
  and (sqlc.narg('status')::application_status is null or status = sqlc.narg('status'))
  and (sqlc.narg('company_id')::bigint is null or company_id = sqlc.narg('company_id'))
order by id
limit $1;

-- name: UpdateApplication :one
update applications set company_id = $2, offer_id = $3, title = $4, kind = $5, url = $6,
    status = coalesce(sqlc.narg('status')::application_status, 'a_postuler'),
    applied_on = $7, next_action = $8, next_action_on = $9, cv_version = $10, cover_letter = $11, notes = $12
where id = $1 returning *;

-- name: UpdateApplicationStatus :one
update applications set status = $2 where id = $1 returning *;

-- name: DeleteApplication :execrows
delete from applications where id = $1;

-- name: CreateInteraction :one
insert into interactions (application_id, contact_id, happened_on, kind, summary)
values ($1, $2, $3, $4, $5) returning *;

-- name: GetInteraction :one
select * from interactions where id = $1;

-- name: ListInteractions :many
select * from interactions
where (sqlc.narg('after_id')::bigint is null or id > sqlc.narg('after_id'))
  and (sqlc.narg('application_id')::bigint is null or application_id = sqlc.narg('application_id'))
  and (sqlc.narg('contact_id')::bigint is null or contact_id = sqlc.narg('contact_id'))
order by id
limit $1;

-- name: UpdateInteraction :one
update interactions set application_id = $2, contact_id = $3, happened_on = $4, kind = $5, summary = $6
where id = $1 returning *;

-- name: DeleteInteraction :execrows
delete from interactions where id = $1;
