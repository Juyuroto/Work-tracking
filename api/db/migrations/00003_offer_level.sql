-- +goose Up
alter table offers add column level text check (char_length(level) <= 50);

-- +goose Down
alter table offers drop column level;
