package testdb

import (
	"context"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/testcontainers/testcontainers-go/modules/postgres"

	"github.com/Juyuroto/Work-tracking/api/db"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func Run(m *testing.M, pool **pgxpool.Pool) int {
	ctx := context.Background()
	ctr, err := postgres.Run(ctx, "postgres:19-alpine",
		postgres.WithDatabase("test"), postgres.WithUsername("test"), postgres.WithPassword("test"),
		postgres.BasicWaitStrategies())
	if err != nil {
		fmt.Fprintln(os.Stderr, "conteneur postgres:", err)
		return 1
	}
	defer func() { _ = ctr.Terminate(ctx) }()
	dsn, err := ctr.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		fmt.Fprintln(os.Stderr, "dsn:", err)
		return 1
	}
	p, err := pgxpool.New(ctx, dsn)
	if err != nil {
		fmt.Fprintln(os.Stderr, "pool:", err)
		return 1
	}
	defer p.Close()
	if err := store.Migrate(ctx, p); err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		return 1
	}
	*pool = p
	return m.Run()
}

func Reset(t *testing.T, pool *pgxpool.Pool) *store.Store {
	t.Helper()
	ctx := t.Context()
	_, err := pool.Exec(ctx, `truncate users, sessions, api_tokens, companies, contacts, applications, interactions, offers, agent_runs restart identity cascade`)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := db.FS.ReadFile("migrations/00002_profile_initial.sql")
	if err != nil {
		t.Fatal(err)
	}
	body, ok := strings.CutPrefix(string(raw), "-- +goose Up")
	up, down, found := strings.Cut(body, "-- +goose Down")
	if !ok || !found || !strings.Contains(up, "insert into profile") || !strings.Contains(down, "delete from profile") {
		t.Fatal("migration 00002_profile_initial.sql: format inattendu (marqueurs goose Up/Down ou insert into profile introuvables)")
	}
	if _, err := pool.Exec(ctx, `delete from profile`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, up); err != nil {
		t.Fatal(err)
	}
	return store.NewStore(pool)
}
