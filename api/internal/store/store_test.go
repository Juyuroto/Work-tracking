package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

var ctx = context.Background()

func TestMigrationsProfile(t *testing.T) {
	s := newStore(t)
	raw, err := s.GetProfile(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var p struct {
		Recherche []map[string]any `json:"recherche"`
		Score     int              `json:"score_min_notification"`
	}
	if err := json.Unmarshal(raw, &p); err != nil || len(p.Recherche) != 2 || p.Score != 80 {
		t.Fatalf("profil initial inattendu : %v %+v", err, p)
	}
	if _, err := testPool.Exec(ctx, `insert into profile (data) values ('{}')`); err == nil {
		t.Fatal("une seconde ligne profile doit être refusée")
	}
	if _, err := testPool.Exec(ctx, `insert into profile (singleton, data) values (false, '{}')`); err == nil {
		t.Fatal("singleton=false doit être refusé")
	}
	if _, err := s.UpdateProfile(ctx, []byte(`{"score_min_notification": 50}`)); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UpdateProfile(ctx, raw); err != nil {
		t.Fatal(err)
	}
}

func TestUpdatedAtTrigger(t *testing.T) {
	s := newStore(t)
	c, err := s.CreateCompany(ctx, CreateCompanyParams{Name: "Acme"})
	if err != nil {
		t.Fatal(err)
	}
	time.Sleep(10 * time.Millisecond)
	c2, err := s.UpdateCompany(ctx, UpdateCompanyParams{ID: c.ID, Name: "Acme", City: ptr("Bordeaux")})
	if err != nil {
		t.Fatal(err)
	}
	if !c2.UpdatedAt.After(c.UpdatedAt) || !c2.CreatedAt.Equal(c.CreatedAt) {
		t.Fatalf("updated_at non mis à jour : %v -> %v", c.UpdatedAt, c2.UpdatedAt)
	}
}

func TestUpsertOffer(t *testing.T) {
	s := newStore(t)
	o1, created, err := s.UpsertOffer(ctx, InsertOfferParams{
		Url: "https://Jobs.example.com/o/1/?utm_source=a#x", Title: "Stage réseau", CompanyName: "Acme",
		City: ptr("Bordeaux"), Kind: OfferKindStage, Source: "wttj", Score: ptr(int32(70)), Tech: []string{"linux"},
		Description: ptr("desc"), Level: ptr("Bac+3"),
	})
	if err != nil || !created {
		t.Fatalf("création : created=%v err=%v", created, err)
	}
	if o1.Url != "https://jobs.example.com/o/1" || o1.Status != OfferStatusNouvelle {
		t.Fatalf("offre créée inattendue : %+v", o1)
	}

	o2, created, err := s.UpsertOffer(ctx, InsertOfferParams{
		Url: "https://jobs.example.com/o/1?gclid=abc", Title: "Stage réseau", CompanyName: "Acme",
		City: ptr("Bordeaux"), Kind: OfferKindAlternance, Source: "wttj", Score: ptr(int32(85)),
		ScoreReason: ptr("bon match"), Level: ptr("Bac+5"),
	})
	if err != nil || created || o2.ID != o1.ID {
		t.Fatalf("même url : created=%v id=%d/%d err=%v", created, o2.ID, o1.ID, err)
	}
	if *o2.Score != 85 || *o2.ScoreReason != "bon match" || o2.Level == nil || *o2.Level != "Bac+5" {
		t.Errorf("champs fournis non mis à jour : %+v", o2)
	}
	if o2.Description == nil || *o2.Description != "desc" || !slices.Equal(o2.Tech, []string{"linux"}) {
		t.Errorf("champs non fournis écrasés : desc=%v tech=%v", o2.Description, o2.Tech)
	}
	if o2.Kind != OfferKindStage {
		t.Errorf("kind ne doit pas changer par upsert : %s", o2.Kind)
	}

	o3, created, err := s.UpsertOffer(ctx, InsertOfferParams{
		Url: "https://autre-site.example.org/offre/9", Title: " STAGE  réseau", CompanyName: "acme",
		City: ptr("bordeaux"), Kind: OfferKindStage, Source: "hellowork", Score: ptr(int32(90)),
	})
	if err != nil || created || o3.ID != o1.ID || o3.Url != o1.Url || o3.Source != "hellowork" {
		t.Fatalf("même fingerprint : created=%v %+v err=%v", created, o3, err)
	}

	if _, err := s.DiscardOffer(ctx, o1.ID, "trop loin"); err != nil {
		t.Fatal(err)
	}
	o4, created, err := s.UpsertOffer(ctx, InsertOfferParams{
		Url: o1.Url, Title: "Stage réseau", CompanyName: "Acme", City: ptr("Bordeaux"), Kind: OfferKindStage,
		Source: "wttj", FoundAt: ptr(day(2020, 1, 1)),
	})
	if err != nil || created {
		t.Fatal(created, err)
	}
	if o4.Status != OfferStatusEcartee || o4.DiscardReason == nil || *o4.DiscardReason != "trop loin" || !o4.FoundAt.Equal(o1.FoundAt) {
		t.Errorf("status/discard_reason/found_at modifiés : %+v", o4)
	}
	var n int
	if err := testPool.QueryRow(ctx, `select count(*) from offers`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("une seule ligne attendue, %d (%v)", n, err)
	}

	if _, _, err := s.UpsertOffer(ctx, InsertOfferParams{Url: "pas une url", Title: "x", CompanyName: "y", Kind: OfferKindStage, Source: "z"}); !errors.Is(err, ErrInvalidURL) {
		t.Errorf("url invalide : %v", err)
	}
	if _, _, err := s.UpsertOffer(ctx, InsertOfferParams{Url: "https://x.example/1", Title: "x", CompanyName: "y", Kind: OfferKindStage, Source: "z", Score: ptr(int32(101))}); err == nil {
		t.Error("score > 100 doit être refusé")
	}
}

func TestOfferTransitions(t *testing.T) {
	s := newStore(t)
	a := mkOffer(t, s, "https://x.example/a", "Stage A", "Acme", nil)

	offer, app, err := s.RetainOffer(ctx, a.ID)
	if err != nil {
		t.Fatal(err)
	}
	if offer.Status != OfferStatusRetenue || app.Status != ApplicationStatusAPostuler || app.OfferID == nil || *app.OfferID != a.ID ||
		app.Title != "Stage A" || app.Kind != ApplicationKindStage {
		t.Fatalf("retain : %+v / %+v", offer, app)
	}
	if _, _, err := s.RetainOffer(ctx, a.ID); !errors.Is(err, ErrConflict) {
		t.Errorf("retain deux fois : %v", err)
	}
	if _, err := s.DiscardOffer(ctx, a.ID, "x"); !errors.Is(err, ErrConflict) {
		t.Errorf("discard d'une retenue : %v", err)
	}
	if _, err := s.ExpireOffer(ctx, a.ID); !errors.Is(err, ErrConflict) {
		t.Errorf("expire d'une retenue : %v", err)
	}
	if _, _, err := s.RetainOffer(ctx, 9999); !errors.Is(err, ErrNotFound) {
		t.Errorf("retain inconnue : %v", err)
	}

	b := mkOffer(t, s, "https://x.example/b", "Stage B", "ACME", nil)
	_, app2, err := s.RetainOffer(ctx, b.ID)
	if err != nil || app2.CompanyID != app.CompanyID {
		t.Fatalf("société non réutilisée : %+v %v", app2, err)
	}
	var n int
	if err := testPool.QueryRow(ctx, `select count(*) from companies`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("1 société attendue, %d", n)
	}

	c := mkOffer(t, s, "https://x.example/c", "Stage C", "Autre", nil)
	d, err := s.DiscardOffer(ctx, c.ID, "hors périmètre")
	if err != nil || d.Status != OfferStatusEcartee || *d.DiscardReason != "hors périmètre" {
		t.Fatalf("discard : %+v %v", d, err)
	}
	if _, err := s.DiscardOffer(ctx, c.ID, "encore"); !errors.Is(err, ErrConflict) {
		t.Errorf("discard deux fois : %v", err)
	}
	if _, _, err := s.RetainOffer(ctx, c.ID); !errors.Is(err, ErrConflict) {
		t.Errorf("retain d'une écartée : %v", err)
	}

	e := mkOffer(t, s, "https://x.example/e", "Stage E", "Autre", nil)
	x, err := s.ExpireOffer(ctx, e.ID)
	if err != nil || x.Status != OfferStatusExpiree {
		t.Fatalf("expire : %+v %v", x, err)
	}
	if _, err := s.ExpireOffer(ctx, e.ID); !errors.Is(err, ErrConflict) {
		t.Errorf("expire deux fois : %v", err)
	}
	if _, err := s.ExpireOffer(ctx, 9999); !errors.Is(err, ErrNotFound) {
		t.Errorf("expire inconnue : %v", err)
	}
	if _, err := s.DiscardOffer(ctx, 9999, "x"); !errors.Is(err, ErrNotFound) {
		t.Errorf("discard inconnue : %v", err)
	}
}

func TestForeignKeys(t *testing.T) {
	s := newStore(t)
	co, _ := s.CreateCompany(ctx, CreateCompanyParams{Name: "Acme"})
	ct, err := s.CreateContact(ctx, CreateContactParams{CompanyID: &co.ID, Name: "Jo"})
	if err != nil {
		t.Fatal(err)
	}
	of := mkOffer(t, s, "https://x.example/a", "Stage", "Acme", nil)
	app, err := s.CreateApplication(ctx, CreateApplicationParams{CompanyID: co.ID, OfferID: &of.ID, Title: "Stage", Kind: ApplicationKindStage})
	if err != nil || app.Status != ApplicationStatusAPostuler {
		t.Fatalf("%+v %v", app, err)
	}
	it, err := s.CreateInteraction(ctx, CreateInteractionParams{ApplicationID: app.ID, ContactID: &ct.ID, HappenedOn: day(2026, 12, 1), Kind: InteractionKindMail})
	if err != nil {
		t.Fatal(err)
	}

	if _, err := testPool.Exec(ctx, `delete from offers where id = $1`, of.ID); err != nil {
		t.Fatal(err)
	}
	if got, _ := s.GetApplication(ctx, app.ID); got.OfferID != nil {
		t.Error("offer_id devrait être null")
	}
	if n, err := s.DeleteContact(ctx, ct.ID); err != nil || n != 1 {
		t.Fatal(n, err)
	}
	if got, _ := s.GetInteraction(ctx, it.ID); got.ContactID != nil {
		t.Error("contact_id devrait être null")
	}
	ct2, _ := s.CreateContact(ctx, CreateContactParams{CompanyID: &co.ID, Name: "Al"})
	if n, err := s.DeleteCompany(ctx, co.ID); err != nil || n != 1 {
		t.Fatal(n, err)
	}
	if got, _ := s.GetContact(ctx, ct2.ID); got.CompanyID != nil {
		t.Error("company_id devrait être null")
	}
	if _, err := s.GetApplication(ctx, app.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("application non supprimée en cascade : %v", err)
	}
	if _, err := s.GetInteraction(ctx, it.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("interaction non supprimée en cascade : %v", err)
	}

	if _, err := s.CreateCompany(ctx, CreateCompanyParams{Name: "x"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateCompany(ctx, CreateCompanyParams{Name: "X"}); !IsUniqueViolation(err) {
		t.Errorf("nom de société unique insensible à la casse : %v", err)
	}
	if _, err := s.CreateApplication(ctx, CreateApplicationParams{CompanyID: 9999, Title: "t", Kind: ApplicationKindCdi}); !IsForeignKeyViolation(err) {
		t.Errorf("clé étrangère : %v", err)
	}
}

func ids(offers []Offer) []int64 {
	r := make([]int64, len(offers))
	for i, o := range offers {
		r[i] = o.ID
	}
	return r
}

func TestOffersPagination(t *testing.T) {
	s := newStore(t)
	const total, limit = 23, 5
	scores := []*int32{ptr(int32(90)), ptr(int32(50)), nil, ptr(int32(90)), ptr(int32(0)), ptr(int32(50))}
	for i := range total {
		mkOffer(t, s, "https://x.example/"+string(rune('a'+i)), "Stage "+string(rune('a'+i)), "Co", scores[i%len(scores)])
	}
	for _, id := range []int64{3, 11, 7, 20} {
		if _, err := s.UpdateOfferFields(ctx, UpdateOfferFieldsParams{ID: id, Description: ptr("maj")}); err != nil {
			t.Fatal(err)
		}
	}

	byScore := func(after *Offer, lim int32) []Offer {
		p := ListOffersByScoreParams{Limit: lim}
		if after != nil {
			p.AfterID, p.AfterScore = &after.ID, ptr(after.ScoreKey())
		}
		r, err := s.ListOffersByScore(ctx, p)
		if err != nil {
			t.Fatal(err)
		}
		return r
	}
	byRecent := func(after *Offer, lim int32) []Offer {
		p := ListOffersRecentParams{Limit: lim}
		if after != nil {
			p.AfterID, p.AfterUpdatedAt = &after.ID, &after.UpdatedAt
		}
		r, err := s.ListOffersRecent(ctx, p)
		if err != nil {
			t.Fatal(err)
		}
		return r
	}
	for name, list := range map[string]func(*Offer, int32) []Offer{"score": byScore, "recent": byRecent} {
		want := ids(list(nil, 1000))
		if len(want) != total {
			t.Fatalf("%s : %d offres", name, len(want))
		}
		var got []int64
		var after *Offer
		for {
			page := list(after, limit+1)
			hasNext := len(page) > limit
			if hasNext {
				page = page[:limit]
			}
			got = append(got, ids(page)...)
			if !hasNext {
				break
			}
			after = &page[len(page)-1]
		}
		if !slices.Equal(got, want) {
			t.Errorf("%s : pagination %v != %v", name, got, want)
		}
	}
	all := byScore(nil, 1000)
	if all[0].ScoreKey() != 90 || all[len(all)-1].ScoreKey() != -1 && all[len(all)-1].ScoreKey() != 0 {
		t.Errorf("tri score inattendu : premier %d dernier %d", all[0].ScoreKey(), all[len(all)-1].ScoreKey())
	}
	if rec := byRecent(nil, 1); rec[0].ID != 20 {
		t.Errorf("l'offre la plus récemment modifiée doit être en tête : %d", rec[0].ID)
	}
}

func TestOffersFilters(t *testing.T) {
	s := newStore(t)
	a := mkOffer(t, s, "https://x.example/1", "Admin systèmes", "Acme", ptr(int32(80)))
	mkOffer(t, s, "https://x.example/2", "DevOps 100% cloud", "Globex", ptr(int32(40)))
	if _, err := s.ExpireOffer(ctx, a.ID); err != nil {
		t.Fatal(err)
	}
	count := func(p ListOffersByScoreParams) int {
		p.Limit = 100
		r, err := s.ListOffersByScore(ctx, p)
		if err != nil {
			t.Fatal(err)
		}
		return len(r)
	}
	if n := count(ListOffersByScoreParams{Status: ptr(OfferStatusExpiree)}); n != 1 {
		t.Errorf("status : %d", n)
	}
	if n := count(ListOffersByScoreParams{MinScore: ptr(int32(50))}); n != 1 {
		t.Errorf("min_score : %d", n)
	}
	if n := count(ListOffersByScoreParams{Q: ptr("ACME")}); n != 1 {
		t.Errorf("q sur l'entreprise : %d", n)
	}
	if n := count(ListOffersByScoreParams{Q: ptr("devops")}); n != 1 {
		t.Errorf("q sur le titre : %d", n)
	}
	if n := count(ListOffersByScoreParams{Q: ptr("100%")}); n != 1 {
		t.Errorf("q avec %% : %d", n)
	}
	if n := count(ListOffersByScoreParams{Q: ptr("%")}); n != 1 {
		t.Errorf("%% doit être littéral : %d", n)
	}
	if n := count(ListOffersByScoreParams{Kind: ptr(OfferKindAlternance)}); n != 0 {
		t.Errorf("kind : %d", n)
	}
}

func TestDashboard(t *testing.T) {
	s := newStore(t)
	mkOffer(t, s, "https://x.example/1", "Haut", "A", ptr(int32(80)))
	mkOffer(t, s, "https://x.example/2", "Bas", "B", ptr(int32(79)))
	mkOffer(t, s, "https://x.example/3", "Sans", "C", nil)
	hi := mkOffer(t, s, "https://x.example/4", "Écartée", "D", ptr(int32(95)))
	if _, err := s.DiscardOffer(ctx, hi.ID, "non"); err != nil {
		t.Fatal(err)
	}

	news, err := s.ListNewOffersAboveThreshold(ctx, 50)
	if err != nil || len(news) != 1 || news[0].Title != "Haut" {
		t.Fatalf("nouvelles ≥ 80 : %+v %v", news, err)
	}
	counts, err := s.CountOffersByStatus(ctx)
	if err != nil {
		t.Fatal(err)
	}
	m := map[OfferStatus]int64{}
	for _, c := range counts {
		m[c.Status] = c.Total
	}
	if m[OfferStatusNouvelle] != 3 || m[OfferStatusEcartee] != 1 {
		t.Errorf("compteurs offres : %v", m)
	}

	co, _ := s.CreateCompany(ctx, CreateCompanyParams{Name: "Acme"})
	mk := func(st ApplicationStatus, due *time.Time) {
		_, err := s.CreateApplication(ctx, CreateApplicationParams{CompanyID: co.ID, Title: "t", Kind: ApplicationKindStage, Status: &st, NextActionOn: due})
		if err != nil {
			t.Fatal(err)
		}
	}
	today := day(2026, 12, 9)
	mk(ApplicationStatusEnvoyee, ptr(day(2026, 12, 8)))
	mk(ApplicationStatusRelancee, &today)
	mk(ApplicationStatusEnvoyee, ptr(day(2026, 12, 10)))
	mk(ApplicationStatusEnvoyee, nil)
	mk(ApplicationStatusRefus, ptr(day(2026, 12, 1)))
	due, err := s.ListDueFollowups(ctx, ListDueFollowupsParams{Today: today, MaxRows: 50})
	if err != nil || len(due) != 2 {
		t.Fatalf("relances dues : %d %v", len(due), err)
	}
	if due[0].NextActionOn.After(*due[1].NextActionOn) {
		t.Error("tri par date attendu")
	}
	ac, err := s.CountApplicationsByStatus(ctx)
	if err != nil || len(ac) != 3 {
		t.Errorf("compteurs candidatures : %+v %v", ac, err)
	}
}

func TestAuthQueries(t *testing.T) {
	s := newStore(t)
	u, err := s.CreateUser(ctx, CreateUserParams{Email: "Alain@Example.com", PasswordHash: "h"})
	if err != nil {
		t.Fatal(err)
	}
	if got, err := s.GetUserByEmail(ctx, "alain@example.com"); err != nil || got.ID != u.ID {
		t.Errorf("email insensible à la casse : %v", err)
	}

	live, expired := []byte("live"), []byte("expired")
	if _, err := s.CreateSession(ctx, CreateSessionParams{UserID: u.ID, TokenHash: live, ExpiresAt: time.Now().Add(time.Hour)}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateSession(ctx, CreateSessionParams{UserID: u.ID, TokenHash: expired, ExpiresAt: time.Now().Add(-time.Minute)}); err != nil {
		t.Fatal(err)
	}
	if got, err := s.GetSessionByHash(ctx, live); err != nil || got.UserID != u.ID || got.Email == "" {
		t.Errorf("session valide : %+v %v", got, err)
	}
	if _, err := s.GetSessionByHash(ctx, expired); !errors.Is(err, ErrNotFound) {
		t.Errorf("session expirée visible : %v", err)
	}
	if n, err := s.DeleteExpiredSessions(ctx); err != nil || n != 1 {
		t.Errorf("purge : %d %v", n, err)
	}
	if err := s.DeleteSessionByHash(ctx, live); err != nil {
		t.Fatal(err)
	}
	if _, err := s.GetSessionByHash(ctx, live); !errors.Is(err, ErrNotFound) {
		t.Errorf("session supprimée visible : %v", err)
	}

	tok, err := s.CreateAPIToken(ctx, CreateAPITokenParams{Name: "agent", TokenHash: []byte("t1"), Scopes: []string{"offers:read"}})
	if err != nil {
		t.Fatal(err)
	}
	if got, err := s.GetAPITokenByHash(ctx, []byte("t1")); err != nil || got.ID != tok.ID {
		t.Fatalf("jeton actif : %v", err)
	}
	if err := s.TouchAPIToken(ctx, tok.ID); err != nil {
		t.Fatal(err)
	}
	got, _ := s.GetAPITokenByHash(ctx, []byte("t1"))
	if got.LastUsedAt == nil {
		t.Error("last_used_at non renseigné")
	}
	rev, err := s.RevokeAPIToken(ctx, tok.ID)
	if err != nil || rev.RevokedAt == nil {
		t.Fatalf("révocation : %v", err)
	}
	if rev2, _ := s.RevokeAPIToken(ctx, tok.ID); !rev2.RevokedAt.Equal(*rev.RevokedAt) {
		t.Error("la révocation doit être idempotente")
	}
	if _, err := s.GetAPITokenByHash(ctx, []byte("t1")); !errors.Is(err, ErrNotFound) {
		t.Errorf("jeton révoqué visible : %v", err)
	}
	if list, err := s.ListAPITokens(ctx, ListAPITokensParams{Limit: 10}); err != nil || len(list) != 1 {
		t.Errorf("la liste garde les jetons révoqués : %d %v", len(list), err)
	}
	if _, err := s.RevokeAPIToken(ctx, 9999); !errors.Is(err, ErrNotFound) {
		t.Errorf("révoquer un inconnu : %v", err)
	}
}

func TestAgentRuns(t *testing.T) {
	s := newStore(t)
	r, err := s.CreateAgentRun(ctx, AgentRunKindMatin)
	if err != nil || r.FinishedAt != nil || r.OffersAdded != 0 {
		t.Fatalf("%+v %v", r, err)
	}
	p := MarkAgentRunFinishedParams{ID: r.ID, Status: ptr(AgentRunStatusOk), Sources: []byte(`{"wttj":{"seen":3,"added":1}}`), OffersAdded: ptr(int32(1)), Summary: ptr("ok")}
	done, err := s.FinishAgentRun(ctx, p)
	if err != nil || done.FinishedAt == nil || done.OffersAdded != 1 || *done.Status != AgentRunStatusOk {
		t.Fatalf("fin : %+v %v", done, err)
	}
	if _, err := s.FinishAgentRun(ctx, p); !errors.Is(err, ErrConflict) {
		t.Errorf("fin d'un run fini : %v", err)
	}
	p.ID = 9999
	if _, err := s.FinishAgentRun(ctx, p); !errors.Is(err, ErrNotFound) {
		t.Errorf("fin d'un run inconnu : %v", err)
	}
	r2, _ := s.CreateAgentRun(ctx, AgentRunKindSoir)
	list, err := s.ListAgentRuns(ctx, ListAgentRunsParams{Limit: 10})
	if err != nil || len(list) != 2 || list[0].ID != r2.ID {
		t.Errorf("liste du plus récent au plus ancien : %+v %v", list, err)
	}
	if list, _ := s.ListAgentRuns(ctx, ListAgentRunsParams{Limit: 10, Kind: ptr(AgentRunKindMatin)}); len(list) != 1 {
		t.Errorf("filtre kind : %d", len(list))
	}
	if list, _ := s.ListAgentRuns(ctx, ListAgentRunsParams{Limit: 10, BeforeID: &r2.ID}); len(list) != 1 || list[0].ID != r.ID {
		t.Errorf("curseur : %+v", list)
	}
}

func TestCRUDFilters(t *testing.T) {
	s := newStore(t)
	a, _ := s.CreateCompany(ctx, CreateCompanyParams{Name: "Acme"})
	b, _ := s.CreateCompany(ctx, CreateCompanyParams{Name: "Globex", City: ptr("Paris")})
	if l, err := s.ListCompanies(ctx, ListCompaniesParams{Limit: 10, Q: ptr("glo")}); err != nil || len(l) != 1 || l[0].ID != b.ID {
		t.Errorf("q companies : %v %v", l, err)
	}
	up, err := s.UpdateCompany(ctx, UpdateCompanyParams{ID: b.ID, Name: "Globex"})
	if err != nil || up.City != nil {
		t.Errorf("remplacement complet : %+v %v", up, err)
	}
	if l, _ := s.ListCompanies(ctx, ListCompaniesParams{Limit: 1, AfterID: &a.ID}); len(l) != 1 || l[0].ID != b.ID {
		t.Errorf("curseur companies : %v", l)
	}
	c1, _ := s.CreateContact(ctx, CreateContactParams{CompanyID: &a.ID, Name: "Jo"})
	if _, err := s.CreateContact(ctx, CreateContactParams{CompanyID: &b.ID, Name: "Al"}); err != nil {
		t.Fatal(err)
	}
	if l, _ := s.ListContacts(ctx, ListContactsParams{Limit: 10, CompanyID: &a.ID}); len(l) != 1 || l[0].ID != c1.ID {
		t.Errorf("filtre contacts : %v", l)
	}
	app, _ := s.CreateApplication(ctx, CreateApplicationParams{CompanyID: a.ID, Title: "t", Kind: ApplicationKindStage})
	app2, err := s.UpdateApplicationStatus(ctx, UpdateApplicationStatusParams{ID: app.ID, Status: ApplicationStatusEntretien})
	if err != nil || app2.Status != ApplicationStatusEntretien {
		t.Fatalf("statut : %+v %v", app2, err)
	}
	if l, _ := s.ListApplications(ctx, ListApplicationsParams{Limit: 10, Status: ptr(ApplicationStatusEntretien), CompanyID: &a.ID}); len(l) != 1 {
		t.Errorf("filtre applications : %d", len(l))
	}
	if _, err := s.CreateInteraction(ctx, CreateInteractionParams{ApplicationID: app.ID, ContactID: &c1.ID, HappenedOn: day(2026, 12, 1), Kind: InteractionKindAppel}); err != nil {
		t.Fatal(err)
	}
	if l, _ := s.ListInteractions(ctx, ListInteractionsParams{Limit: 10, ContactID: &c1.ID}); len(l) != 1 {
		t.Errorf("filtre interactions : %d", len(l))
	}
	if _, err := s.GetCompany(ctx, 9999); !errors.Is(err, ErrNotFound) {
		t.Errorf("inconnu : %v", err)
	}
}

func TestUpsertConcurrent(t *testing.T) {
	s := newStore(t)
	const n = 12
	var created atomic.Int32
	var wg sync.WaitGroup
	errs := make(chan error, n)
	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, c, err := s.UpsertOffer(ctx, InsertOfferParams{
				Url: "https://x.example/same", Title: "Stage", CompanyName: "Acme", Kind: OfferKindStage, Source: "manuel",
			})
			if c {
				created.Add(1)
			}
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Error(err)
		}
	}
	var rows int
	if err := testPool.QueryRow(ctx, `select count(*) from offers`).Scan(&rows); err != nil || rows != 1 || created.Load() != 1 {
		t.Fatalf("lignes=%d created=%d err=%v", rows, created.Load(), err)
	}
}

func TestRetainConcurrentSameCompany(t *testing.T) {
	s := newStore(t)
	var wg sync.WaitGroup
	errs := make(chan error, 6)
	for i := range 6 {
		o := mkOffer(t, s, fmt.Sprintf("https://x.example/%d", i), fmt.Sprintf("Stage %d", i), "Nouvelle Co", nil)
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _, err := s.RetainOffer(ctx, o.ID)
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Error(err)
		}
	}
	var n int
	if err := testPool.QueryRow(ctx, `select count(*) from companies`).Scan(&n); err != nil || n != 1 {
		t.Fatalf("1 société attendue : %d %v", n, err)
	}
}

func TestPaginationAfterScoreNull(t *testing.T) {
	s := newStore(t)
	mkOffer(t, s, "https://x.example/1", "A", "Co", ptr(int32(10)))
	mkOffer(t, s, "https://x.example/2", "B", "Co", nil)
	o := mkOffer(t, s, "https://x.example/3", "C", "Co", nil)
	r, err := s.ListOffersByScore(ctx, ListOffersByScoreParams{Limit: 10, AfterID: &o.ID})
	if err != nil || len(r) != 1 || r[0].Title != "B" {
		t.Fatalf("after_score absent : %+v %v", r, err)
	}
}
