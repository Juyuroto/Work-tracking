package store

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
)

var testPool *pgxpool.Pool

func TestMain(m *testing.M) { os.Exit(run(m)) }

func run(m *testing.M) int {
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
	testPool, err = pgxpool.New(ctx, dsn)
	if err != nil {
		fmt.Fprintln(os.Stderr, "pool:", err)
		return 1
	}
	defer testPool.Close()
	if err := Migrate(ctx, testPool); err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		return 1
	}
	return m.Run()
}

func newStore(t *testing.T) *Store {
	t.Helper()
	_, err := testPool.Exec(context.Background(),
		`truncate users, sessions, api_tokens, companies, contacts, offers, applications, interactions, agent_runs restart identity cascade`)
	if err != nil {
		t.Fatal(err)
	}
	return NewStore(testPool)
}

func ptr[T any](v T) *T { return &v }

func day(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }

func mkOffer(t *testing.T, s *Store, url, title, company string, score *int32) Offer {
	t.Helper()
	o, created, err := s.UpsertOffer(context.Background(), InsertOfferParams{
		Url: url, Title: title, CompanyName: company, Kind: OfferKindStage, Source: "manuel", Score: score,
	})
	if err != nil || !created {
		t.Fatalf("création offre %s: created=%v err=%v", url, created, err)
	}
	return o
}
