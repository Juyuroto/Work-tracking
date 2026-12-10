-- name: LockOfferUpsert :exec
select pg_advisory_xact_lock(7301);

-- name: GetOffer :one
select * from offers where id = $1;

-- name: GetOfferByURL :one
select * from offers where url = $1;

-- name: GetOfferByFingerprint :one
select * from offers where fingerprint = $1;

-- name: InsertOffer :one
insert into offers (url, fingerprint, title, company_name, city, remote, kind, source, published_on, start_on,
    duration_months, description, tech, score, score_reason, level, found_at)
values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, coalesce(sqlc.narg('tech')::text[], '{}'), $13, $14, $15,
    coalesce(sqlc.narg('found_at')::timestamptz, now()))
returning *;

-- name: UpdateOfferFields :one
update offers set
    title = coalesce(sqlc.narg('title'), title),
    company_name = coalesce(sqlc.narg('company_name'), company_name),
    city = coalesce(sqlc.narg('city'), city),
    remote = coalesce(sqlc.narg('remote')::offer_remote, remote),
    kind = coalesce(sqlc.narg('kind')::offer_kind, kind),
    source = coalesce(sqlc.narg('source'), source),
    published_on = coalesce(sqlc.narg('published_on')::date, published_on),
    start_on = coalesce(sqlc.narg('start_on')::date, start_on),
    duration_months = coalesce(sqlc.narg('duration_months')::int, duration_months),
    description = coalesce(sqlc.narg('description'), description),
    tech = coalesce(sqlc.narg('tech')::text[], tech),
    score = coalesce(sqlc.narg('score')::int, score),
    score_reason = coalesce(sqlc.narg('score_reason'), score_reason),
    level = coalesce(sqlc.narg('level'), level)
where id = sqlc.arg('id') returning *;

-- name: ListOffersByScore :many
select * from offers
where (sqlc.narg('status')::offer_status is null or status = sqlc.narg('status'))
  and (sqlc.narg('kind')::offer_kind is null or kind = sqlc.narg('kind'))
  and (sqlc.narg('min_score')::int is null or score >= sqlc.narg('min_score'))
  and (sqlc.narg('q')::text is null
       or title ilike '%' || like_escape(sqlc.narg('q')) || '%' or company_name ilike '%' || like_escape(sqlc.narg('q')) || '%')
  and (sqlc.narg('after_id')::bigint is null
       or (coalesce(score, -1), id) < (coalesce(sqlc.narg('after_score')::int, -1), sqlc.narg('after_id')::bigint))
order by coalesce(score, -1) desc, id desc
limit $1;

-- name: ListOffersRecent :many
select * from offers
where (sqlc.narg('status')::offer_status is null or status = sqlc.narg('status'))
  and (sqlc.narg('kind')::offer_kind is null or kind = sqlc.narg('kind'))
  and (sqlc.narg('min_score')::int is null or score >= sqlc.narg('min_score'))
  and (sqlc.narg('q')::text is null
       or title ilike '%' || like_escape(sqlc.narg('q')) || '%' or company_name ilike '%' || like_escape(sqlc.narg('q')) || '%')
  and (sqlc.narg('after_id')::bigint is null
       or (updated_at, id) < (sqlc.narg('after_updated_at')::timestamptz, sqlc.narg('after_id')::bigint))
order by updated_at desc, id desc
limit $1;

-- name: MarkOfferRetained :one
update offers set status = 'retenue' where id = $1 and status = 'nouvelle' returning *;

-- name: MarkOfferDiscarded :one
update offers set status = 'ecartee', discard_reason = $2 where id = $1 and status = 'nouvelle' returning *;

-- name: MarkOfferExpired :one
update offers set status = 'expiree' where id = $1 and status = 'nouvelle' returning *;
