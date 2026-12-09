package main

import (
	"context"
	"database/sql"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/ncruces/go-sqlite3/driver"
	_ "github.com/ncruces/go-sqlite3/embed"
)

type tableReport struct {
	Created int
	Present int
	Skipped int
}

type report struct {
	Companies    tableReport
	Contacts     tableReport
	Applications tableReport
	Interactions tableReport
}

var (
	applicationKinds    = map[string]bool{"stage": true, "alternance": true, "cdi": true, "cdd": true, "autre": true}
	applicationStatuses = map[string]bool{"a_postuler": true, "envoyee": true, "relancee": true, "entretien": true, "offre": true, "refus": true, "sans_reponse": true}
	interactionKinds    = map[string]bool{"mail": true, "appel": true, "entretien": true, "salon": true, "autre": true}
)

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "erreur:", err)
		os.Exit(1)
	}
}

func run(args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("import_v1", flag.ContinueOnError)
	path := fs.String("sqlite", "", "chemin du fichier SQLite v1 (ouvert en lecture seule)")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if *path == "" {
		return errors.New("-sqlite est obligatoire")
	}
	if _, err := os.Stat(*path); err != nil {
		return fmt.Errorf("fichier SQLite: %w", err)
	}
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		return errors.New("DATABASE_URL est obligatoire")
	}

	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return fmt.Errorf("pool postgres: %w", err)
	}
	defer pool.Close()

	rep, skippedNoApp, err := importV1(ctx, *path, pool)
	if err != nil {
		return err
	}
	printReport(stdout, rep, skippedNoApp)
	return nil
}

func printReport(w io.Writer, r report, noApp int) {
	_, _ = fmt.Fprintf(w, "%-14s %8s %10s %8s\n", "table", "créés", "déjà là", "ignorés")
	for _, row := range []struct {
		name string
		t    tableReport
	}{{"companies", r.Companies}, {"contacts", r.Contacts}, {"applications", r.Applications}, {"interactions", r.Interactions}} {
		_, _ = fmt.Fprintf(w, "%-14s %8d %10d %8d\n", row.name, row.t.Created, row.t.Present, row.t.Skipped)
	}
	_, _ = fmt.Fprintf(w, "interactions v1 sans candidature (non importées) : %d\n", noApp)
}

func importV1(ctx context.Context, sqlitePath string, pool *pgxpool.Pool) (report, int, error) {
	var rep report
	src, err := sql.Open("sqlite3", "file:"+sqlitePath+"?mode=ro")
	if err != nil {
		return rep, 0, fmt.Errorf("ouverture SQLite: %w", err)
	}
	defer func() { _ = src.Close() }()
	if err := src.PingContext(ctx); err != nil {
		return rep, 0, fmt.Errorf("ouverture SQLite: %w", err)
	}

	var ready *string
	if err := pool.QueryRow(ctx, `select to_regclass('public.interactions')::text`).Scan(&ready); err != nil {
		return rep, 0, fmt.Errorf("vérification du schéma: %w", err)
	}
	if ready == nil {
		return rep, 0, errors.New("schéma v2 absent : appliquer les migrations (démarrer l'API une fois) avant l'import")
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		return rep, 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	companyIDs, err := importCompanies(ctx, src, tx, &rep.Companies)
	if err != nil {
		return rep, 0, fmt.Errorf("companies: %w", err)
	}
	contactIDs, err := importContacts(ctx, src, tx, companyIDs, &rep.Contacts)
	if err != nil {
		return rep, 0, fmt.Errorf("contacts: %w", err)
	}
	appIDs, err := importApplications(ctx, src, tx, companyIDs, &rep.Applications)
	if err != nil {
		return rep, 0, fmt.Errorf("applications: %w", err)
	}
	noApp, err := importInteractions(ctx, src, tx, appIDs, contactIDs, &rep.Interactions)
	if err != nil {
		return rep, 0, fmt.Errorf("interactions: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return rep, 0, err
	}
	return rep, noApp, nil
}

func keyOf(args []any) string {
	parts := make([]string, len(args))
	for i, a := range args {
		switch v := a.(type) {
		case *string:
			if v == nil {
				parts[i] = "\x00"
			} else {
				parts[i] = "s" + *v
			}
		case *int64:
			if v == nil {
				parts[i] = "\x00"
			} else {
				parts[i] = fmt.Sprintf("i%d", *v)
			}
		default:
			parts[i] = fmt.Sprintf("%v", v)
		}
	}
	return strings.Join(parts, "\x1f")
}

func findOrInsert(ctx context.Context, tx pgx.Tx, t *tableReport, seen map[string]int, find, insert string, findArgs, insertArgs []any) (int64, error) {
	if seen != nil {
		k := keyOf(findArgs)
		find += fmt.Sprintf(" offset %d", seen[k])
		seen[k]++
	}
	var id int64
	err := tx.QueryRow(ctx, find, findArgs...).Scan(&id)
	if err == nil {
		t.Present++
		return id, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return 0, err
	}
	if err := tx.QueryRow(ctx, insert, insertArgs...).Scan(&id); err != nil {
		return 0, err
	}
	t.Created++
	return id, nil
}

func ts(s string) (*time.Time, error) {
	if s == "" {
		return nil, nil
	}
	t, err := time.ParseInLocation("2006-01-02 15:04:05", s, time.UTC)
	if err != nil {
		return nil, fmt.Errorf("horodatage v1 invalide %q", s)
	}
	return &t, nil
}

func nstr(s sql.NullString) *string {
	if !s.Valid || s.String == "" {
		return nil
	}
	return &s.String
}

func nid(n sql.NullInt64, ids map[int64]int64, what string, v1 int64) (*int64, error) {
	if !n.Valid {
		return nil, nil
	}
	id, ok := ids[n.Int64]
	if !ok {
		return nil, fmt.Errorf("%s v1 #%d: référence %d introuvable", what, v1, n.Int64)
	}
	return &id, nil
}

func importCompanies(ctx context.Context, src *sql.DB, tx pgx.Tx, t *tableReport) (map[int64]int64, error) {
	rows, err := src.QueryContext(ctx, `select id, name, sector, city, website, size, notes, created_at from companies order by id`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	ids := map[int64]int64{}
	for rows.Next() {
		var id int64
		var name, created string
		var sector, city, website, size, notes sql.NullString
		if err := rows.Scan(&id, &name, &sector, &city, &website, &size, &notes, &created); err != nil {
			return nil, err
		}
		at, err := ts(created)
		if err != nil {
			return nil, fmt.Errorf("company v1 #%d: %w", id, err)
		}
		v2, err := findOrInsert(ctx, tx, t, nil,
			`select id from companies where name = $1`,
			`insert into companies (name, sector, city, website, size, notes, created_at, updated_at)
			 values ($1, $2, $3, $4, $5, $6, coalesce($7, now()), coalesce($7, now())) returning id`,
			[]any{name},
			[]any{name, nstr(sector), nstr(city), nstr(website), nstr(size), nstr(notes), at})
		if err != nil {
			return nil, fmt.Errorf("company v1 #%d: %w", id, err)
		}
		ids[id] = v2
	}
	return ids, rows.Err()
}

func importContacts(ctx context.Context, src *sql.DB, tx pgx.Tx, companyIDs map[int64]int64, t *tableReport) (map[int64]int64, error) {
	rows, err := src.QueryContext(ctx, `select id, company_id, name, role, email, phone, linkedin, source, notes, created_at from contacts order by id`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	ids := map[int64]int64{}
	seen := map[string]int{}
	for rows.Next() {
		var id int64
		var companyID sql.NullInt64
		var name, created string
		var role, email, phone, linkedin, source, notes sql.NullString
		if err := rows.Scan(&id, &companyID, &name, &role, &email, &phone, &linkedin, &source, &notes, &created); err != nil {
			return nil, err
		}
		cid, err := nid(companyID, companyIDs, "contact", id)
		if err != nil {
			return nil, err
		}
		at, err := ts(created)
		if err != nil {
			return nil, fmt.Errorf("contact v1 #%d: %w", id, err)
		}
		v2, err := findOrInsert(ctx, tx, t, seen,
			`select id from contacts where company_id is not distinct from $1 and name = $2
			 and email is not distinct from $3 and phone is not distinct from $4 order by id limit 1`,
			`insert into contacts (company_id, name, role, email, phone, linkedin, source, notes, created_at, updated_at)
			 values ($1, $2, $3, $4, $5, $6, $7, $8, coalesce($9, now()), coalesce($9, now())) returning id`,
			[]any{cid, name, nstr(email), nstr(phone)},
			[]any{cid, name, nstr(role), nstr(email), nstr(phone), nstr(linkedin), nstr(source), nstr(notes), at})
		if err != nil {
			return nil, fmt.Errorf("contact v1 #%d: %w", id, err)
		}
		ids[id] = v2
	}
	return ids, rows.Err()
}

func importApplications(ctx context.Context, src *sql.DB, tx pgx.Tx, companyIDs map[int64]int64, t *tableReport) (map[int64]int64, error) {
	rows, err := src.QueryContext(ctx, `select id, company_id, title, kind, url, status, applied_on, next_action, next_action_on, cv_version, notes, created_at, updated_at from applications order by id`)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	ids := map[int64]int64{}
	seen := map[string]int{}
	for rows.Next() {
		var id, companyID int64
		var title, kind, status, created, updated string
		var url, appliedOn, nextAction, nextActionOn, cv, notes sql.NullString
		if err := rows.Scan(&id, &companyID, &title, &kind, &url, &status, &appliedOn, &nextAction, &nextActionOn, &cv, &notes, &created, &updated); err != nil {
			return nil, err
		}
		if !applicationKinds[kind] {
			return nil, fmt.Errorf("application v1 #%d: kind inconnu %q", id, kind)
		}
		if !applicationStatuses[status] {
			return nil, fmt.Errorf("application v1 #%d: status inconnu %q", id, status)
		}
		cid, ok := companyIDs[companyID]
		if !ok {
			return nil, fmt.Errorf("application v1 #%d: entreprise %d introuvable", id, companyID)
		}
		cAt, err := ts(created)
		if err != nil {
			return nil, fmt.Errorf("application v1 #%d: %w", id, err)
		}
		uAt, err := ts(updated)
		if err != nil {
			return nil, fmt.Errorf("application v1 #%d: %w", id, err)
		}
		v2, err := findOrInsert(ctx, tx, t, seen,
			`select id from applications where company_id = $1 and title = $2 and kind = $3::application_kind
			 and applied_on is not distinct from $4::date and url is not distinct from $5 order by id limit 1`,
			`insert into applications (company_id, title, kind, url, status, applied_on, next_action, next_action_on, cv_version, notes, created_at, updated_at)
			 values ($1, $2, $3::application_kind, $4, $5::application_status, $6::date, $7, $8::date, $9, $10, coalesce($11, now()), coalesce($12, now())) returning id`,
			[]any{cid, title, kind, nstr(appliedOn), nstr(url)},
			[]any{cid, title, kind, nstr(url), status, nstr(appliedOn), nstr(nextAction), nstr(nextActionOn), nstr(cv), nstr(notes), cAt, uAt})
		if err != nil {
			return nil, fmt.Errorf("application v1 #%d: %w", id, err)
		}
		ids[id] = v2
	}
	return ids, rows.Err()
}

func importInteractions(ctx context.Context, src *sql.DB, tx pgx.Tx, appIDs, contactIDs map[int64]int64, t *tableReport) (int, error) {
	rows, err := src.QueryContext(ctx, `select id, application_id, contact_id, happened_on, kind, summary from interactions order by id`)
	if err != nil {
		return 0, err
	}
	defer func() { _ = rows.Close() }()
	noApp := 0
	seen := map[string]int{}
	for rows.Next() {
		var id int64
		var appID, contactID sql.NullInt64
		var happened, kind string
		var summary sql.NullString
		if err := rows.Scan(&id, &appID, &contactID, &happened, &kind, &summary); err != nil {
			return 0, err
		}
		if !interactionKinds[kind] {
			return 0, fmt.Errorf("interaction v1 #%d: kind inconnu %q", id, kind)
		}
		if !appID.Valid {
			noApp++
			t.Skipped++
			continue
		}
		aid, err := nid(appID, appIDs, "interaction", id)
		if err != nil {
			return 0, err
		}
		cid, err := nid(contactID, contactIDs, "interaction", id)
		if err != nil {
			return 0, err
		}
		_, err = findOrInsert(ctx, tx, t, seen,
			`select id from interactions where application_id = $1 and happened_on = $2::date and kind = $3::interaction_kind
			 and summary is not distinct from $4 and contact_id is not distinct from $5 order by id limit 1`,
			`insert into interactions (application_id, contact_id, happened_on, kind, summary)
			 values ($1, $2, $3::date, $4::interaction_kind, $5) returning id`,
			[]any{*aid, happened, kind, nstr(summary), cid},
			[]any{*aid, cid, happened, kind, nstr(summary)})
		if err != nil {
			return 0, fmt.Errorf("interaction v1 #%d: %w", id, err)
		}
	}
	return noApp, rows.Err()
}
