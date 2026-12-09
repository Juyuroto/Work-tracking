package testdb

import (
	"context"
	"fmt"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/testcontainers/testcontainers-go/modules/postgres"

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
	_, err := pool.Exec(t.Context(), `truncate users, sessions, api_tokens restart identity cascade`)
	if err != nil {
		t.Fatal(err)
	}
	return store.NewStore(pool)
}
