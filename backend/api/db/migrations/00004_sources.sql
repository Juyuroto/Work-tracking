-- +goose Up
create table sources (
    id bigint generated always as identity primary key,
    slug text not null unique check (slug ~ '^[a-z0-9_]{2,40}$'),
    name text not null check (char_length(name) between 1 and 80),
    url text check (url ~* '^https?://[^/]'),
    enabled boolean not null default true,
    notes text check (char_length(notes) <= 500),
    position int not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index sources_position_idx on sources (position, id);

create trigger sources_updated_at before update on sources for each row execute function set_updated_at();

insert into sources (slug, name, url, notes, position) values
    ('labonnealternance', 'La bonne alternance', 'https://labonnealternance.apprentissage.beta.gouv.fr', 'API publique, sinon le site', 1),
    ('france_travail', 'France Travail', 'https://candidat.francetravail.fr/offres/recherche', 'API publique, sinon le site', 2),
    ('wttj', 'Welcome to the Jungle', 'https://www.welcometothejungle.com/fr/jobs', null, 3),
    ('hellowork', 'HelloWork', 'https://www.hellowork.com/fr-fr/emploi.html', null, 4),
    ('apec', 'APEC', 'https://www.apec.fr/candidat/recherche-emploi.html', null, 5),
    ('site_entreprise', 'Site de l’entreprise', null, 'Pages carrières des entreprises ciblées du profil', 6);

-- +goose Down
drop table sources;
