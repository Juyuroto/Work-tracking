-- name: CreateCompany :one
insert into companies (name, sector, city, website, size, notes)
values ($1, $2, $3, $4, $5, $6) returning *;

-- name: GetCompany :one
select * from companies where id = $1;

-- name: ListCompanies :many
select * from companies
where (sqlc.narg('after_id')::bigint is null or id > sqlc.narg('after_id'))
  and (sqlc.narg('q')::text is null or name ilike '%' || like_escape(sqlc.narg('q')) || '%')
order by id
limit $1;

-- name: UpdateCompany :one
update companies set name = $2, sector = $3, city = $4, website = $5, size = $6, notes = $7
where id = $1 returning *;

-- name: DeleteCompany :execrows
delete from companies where id = $1;

-- name: EnsureCompany :one
insert into companies (name, city) values ($1, sqlc.narg('city'))
on conflict (name) do update set name = companies.name
returning id;

-- name: CreateContact :one
insert into contacts (company_id, name, role, email, phone, linkedin, source, notes)
values ($1, $2, $3, $4, $5, $6, $7, $8) returning *;

-- name: GetContact :one
select * from contacts where id = $1;

-- name: ListContacts :many
select * from contacts
where (sqlc.narg('after_id')::bigint is null or id > sqlc.narg('after_id'))
  and (sqlc.narg('company_id')::bigint is null or company_id = sqlc.narg('company_id'))
  and (sqlc.narg('q')::text is null or name ilike '%' || like_escape(sqlc.narg('q')) || '%')
order by id
limit $1;

-- name: UpdateContact :one
update contacts set company_id = $2, name = $3, role = $4, email = $5, phone = $6, linkedin = $7, source = $8, notes = $9
where id = $1 returning *;

-- name: DeleteContact :execrows
delete from contacts where id = $1;
