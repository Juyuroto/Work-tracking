package main

import (
	"bytes"
	"context"
	"database/sql"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/testcontainers/testcontainers-go/modules/postgres"

	"github.com/Juyuroto/Work-tracking/api/db"
)

var pool *pgxpool.Pool

func TestMain(m *testing.M) {
	os.Exit(runMain(m))
}

func runMain(m *testing.M) int {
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
	pool, err = pgxpool.New(ctx, dsn)
	if err != nil {
		fmt.Fprintln(os.Stderr, "pool:", err)
		return 1
	}
	defer pool.Close()
	sqlDB := stdlib.OpenDBFromPool(pool)
	defer func() { _ = sqlDB.Close() }()
	fsys, err := fs.Sub(db.FS, "migrations")
	if err != nil {
		fmt.Fprintln(os.Stderr, "migrations:", err)
		return 1
	}
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, fsys)
	if err == nil {
		_, err = p.Up(ctx)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "migrate:", err)
		return 1
	}
	return m.Run()
}

func v1Schema(t *testing.T) string {
	t.Helper()
	raw, err := os.ReadFile("../backend/db.py")
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`(?s)SCHEMA = """(.*?)"""`).FindSubmatch(raw)
	if m == nil {
		t.Fatal("SCHEMA introuvable dans backend/db.py")
	}
	return string(m[1])
}

func newV1(t *testing.T, data string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "v1.db")
	conn, err := sql.Open("sqlite3", "file:"+path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	if _, err := conn.ExecContext(t.Context(), v1Schema(t)); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.ExecContext(t.Context(), data); err != nil {
		t.Fatal(err)
	}
	return path
}

const sample = `
insert into companies (id, name, sector, created_at) values (1, 'Acme', 'infra', '2026-01-02 03:04:05'), (2, 'Globex', null, '2026-02-01 00:00:00');
insert into contacts (id, company_id, name, email) values (1, 1, 'Alice', 'a@acme.test'), (2, null, 'Bob', null);
insert into applications (id, company_id, title, kind, status, applied_on, url) values
 (1, 1, 'Stage réseau', 'stage', 'envoyee', '2026-03-01', 'https://acme.test/1'),
 (2, 1, 'Alternance DevOps', 'alternance', 'entretien', null, null),
 (3, 2, 'CDI sys', 'cdi', 'sans_reponse', '2026-03-05', null);
insert into interactions (id, application_id, contact_id, happened_on, kind, summary) values
 (1, 1, 1, '2026-03-02', 'mail', 'envoi'),
 (2, 1, null, '2026-03-09', 'appel', null),
 (3, 3, 2, '2026-03-10', 'salon', 'stand'),
 (4, null, 1, '2026-03-11', 'autre', 'orpheline');
`

func reset(t *testing.T) {
	t.Helper()
	if _, err := pool.Exec(t.Context(), `truncate companies, contacts, applications, interactions restart identity cascade`); err != nil {
		t.Fatal(err)
	}
}

func count(t *testing.T, q string) int {
	t.Helper()
	var n int
	if err := pool.QueryRow(t.Context(), q).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestImportAndIdempotence(t *testing.T) {
	reset(t)
	path := newV1(t, sample)

	rep, noApp, err := importV1(t.Context(), path, pool)
	if err != nil {
		t.Fatal(err)
	}
	want := report{
		Companies:    tableReport{Created: 2},
		Contacts:     tableReport{Created: 2},
		Applications: tableReport{Created: 3},
		Interactions: tableReport{Created: 3, Skipped: 1},
	}
	if rep != want || noApp != 1 {
		t.Fatalf("rapport = %+v noApp=%d", rep, noApp)
	}
	for table, n := range map[string]int{"companies": 2, "contacts": 2, "applications": 3, "interactions": 3} {
		if got := count(t, "select count(*) from "+table); got != n {
			t.Fatalf("%s = %d, want %d", table, got, n)
		}
	}
	if got := count(t, `select count(*) from contacts c join companies o on o.id = c.company_id where c.name = 'Alice' and o.name = 'Acme'`); got != 1 {
		t.Fatal("lien contact -> entreprise perdu")
	}
	if got := count(t, `select count(*) from contacts where name = 'Bob' and company_id is null`); got != 1 {
		t.Fatal("contact sans entreprise altéré")
	}
	if got := count(t, `select count(*) from interactions i join applications a on a.id = i.application_id join contacts c on c.id = i.contact_id
		where a.title = 'Stage réseau' and c.name = 'Alice' and i.kind = 'mail' and i.happened_on = '2026-03-02'`); got != 1 {
		t.Fatal("liens d'interaction perdus")
	}
	if got := count(t, `select count(*) from applications where title = 'Alternance DevOps' and kind = 'alternance' and status = 'entretien' and applied_on is null`); got != 1 {
		t.Fatal("candidature altérée")
	}
	if got := count(t, `select count(*) from companies where name = 'Acme' and created_at = '2026-01-02 03:04:05+00'`); got != 1 {
		t.Fatal("created_at v1 non conservé")
	}

	rep, noApp, err = importV1(t.Context(), path, pool)
	if err != nil {
		t.Fatal(err)
	}
	want = report{
		Companies:    tableReport{Present: 2},
		Contacts:     tableReport{Present: 2},
		Applications: tableReport{Present: 3},
		Interactions: tableReport{Present: 3, Skipped: 1},
	}
	if rep != want || noApp != 1 {
		t.Fatalf("2e rapport = %+v noApp=%d", rep, noApp)
	}
	for table, n := range map[string]int{"companies": 2, "contacts": 2, "applications": 3, "interactions": 3} {
		if got := count(t, "select count(*) from "+table); got != n {
			t.Fatalf("doublons %s = %d, want %d", table, got, n)
		}
	}
}

func TestUnknownEnumRollsBack(t *testing.T) {
	reset(t)
	path := newV1(t, `insert into companies (id, name) values (1, 'Acme');`)
	conn, err := sql.Open("sqlite3", "file:"+path)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	if _, err := conn.ExecContext(t.Context(), `pragma ignore_check_constraints = on; insert into applications (company_id, title, kind, status) values (1, 'x', 'stage', 'bizarre')`); err != nil {
		t.Fatal(err)
	}
	_, _, err = importV1(t.Context(), path, pool)
	if err == nil || !strings.Contains(err.Error(), `status inconnu "bizarre"`) {
		t.Fatalf("err = %v", err)
	}
	if got := count(t, `select count(*) from companies`); got != 0 {
		t.Fatalf("transaction non annulée: %d entreprises", got)
	}
}

func TestReadOnlyAndReport(t *testing.T) {
	reset(t)
	path := newV1(t, sample)
	t.Setenv("DATABASE_URL", pool.Config().ConnString())
	var out bytes.Buffer
	if err := run([]string{"-sqlite", path}, &out); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out.String(), "sans candidature (non importées) : 1") || !strings.Contains(out.String(), "companies") {
		t.Fatalf("rapport:\n%s", out.String())
	}
	if err := run(nil, &out); err == nil {
		t.Fatal("-sqlite absent accepté")
	}
}

func TestIdenticalRowsKept(t *testing.T) {
	reset(t)
	path := newV1(t, `
insert into companies (id, name) values (1, 'Acme');
insert into contacts (id, company_id, name) values (1, 1, 'Dup'), (2, 1, 'Dup');
insert into applications (id, company_id, title, kind, status) values (1, 1, 'A', 'stage', 'envoyee');
insert into interactions (application_id, contact_id, happened_on, kind) values (1, 1, '2026-03-02', 'appel'), (1, 2, '2026-03-02', 'appel'), (1, null, '2026-03-02', 'appel'), (1, null, '2026-03-02', 'appel');
`)
	for i := range 2 {
		if _, _, err := importV1(t.Context(), path, pool); err != nil {
			t.Fatal(err)
		}
		if got := count(t, `select count(*) from contacts`); got != 2 {
			t.Fatalf("passe %d: contacts = %d", i, got)
		}
		if got := count(t, `select count(*) from interactions`); got != 4 {
			t.Fatalf("passe %d: interactions = %d", i, got)
		}
		if got := count(t, `select count(distinct contact_id) from interactions where contact_id is not null`); got != 2 {
			t.Fatalf("passe %d: contacts liés distincts = %d", i, got)
		}
	}
}
