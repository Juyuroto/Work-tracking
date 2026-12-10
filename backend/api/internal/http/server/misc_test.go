package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const (
	profilePath = "/api/v1/profile"
	runsPath    = "/api/v1/agent-runs"
)

func validProfile() obj {
	return obj{
		"recherche": []obj{
			{"type": "stage", "debut": "2027-04", "fin": "2027-07"},
			{"type": "alternance", "debut": "2027-09", "commentaire": "école/entreprise"},
		},
		"domaines":               []string{"DevOps"},
		"technos_plus":           []string{"Linux", "Go"},
		"lieux":                  obj{"prioritaires": []string{"Bordeaux"}, "remote_accepte": false, "ailleurs": "si score >= 85"},
		"exclusions":             []string{"commercial"},
		"entreprises_cibles":     []string{"Acme"},
		"entreprises_exclues":    []string{},
		"score_min_notification": 60,
	}
}

func TestProfileGetPut(t *testing.T) {
	e := newEnv(t)
	c := e.session()

	initial := e.ok(c, http.MethodGet, profilePath, nil, http.StatusOK)
	if initial["score_min_notification"].(float64) != 80 || len(initial["recherche"].([]any)) != 2 {
		t.Fatalf("profil initial: %v", initial)
	}

	put := e.ok(c, http.MethodPut, profilePath, validProfile(), http.StatusOK)
	if put["score_min_notification"].(float64) != 60 {
		t.Fatalf("PUT: %v", put)
	}
	var sent obj
	if err := json.Unmarshal([]byte(mustJSON(t, validProfile())), &sent); err != nil {
		t.Fatal(err)
	}
	got := e.ok(c, http.MethodGet, profilePath, nil, http.StatusOK)
	if mustJSON(t, sent) != mustJSON(t, got) {
		t.Fatalf("relecture différente:\n%s\n%s", mustJSON(t, sent), mustJSON(t, got))
	}
}

func mustJSON(t *testing.T, v any) string {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestProfileValidation(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	mutate := func(f func(p obj)) obj {
		p := validProfile()
		f(p)
		return p
	}
	for name, tc := range map[string]struct {
		body  obj
		field string
	}{
		"propriété inconnue":          {mutate(func(p obj) { p["extra"] = 1 }), ""},
		"lieux inconnu":               {mutate(func(p obj) { p["lieux"] = obj{"prioritaires": []string{}, "remote_accepte": true, "x": 1} }), ""},
		"mois invalide":               {mutate(func(p obj) { p["recherche"] = []obj{{"type": "stage", "debut": "2027-13"}} }), "debut"},
		"mois mal formé":              {mutate(func(p obj) { p["recherche"] = []obj{{"type": "stage", "debut": "avril 2027"}} }), "debut"},
		"fin invalide":                {mutate(func(p obj) { p["recherche"] = []obj{{"type": "stage", "debut": "2027-04", "fin": "2027-4"}} }), "fin"},
		"type de recherche":           {mutate(func(p obj) { p["recherche"] = []obj{{"type": "cdi", "debut": "2027-04"}} }), "type"},
		"recherche sans debut":        {mutate(func(p obj) { p["recherche"] = []obj{{"type": "stage"}} }), "debut"},
		"seuil trop haut":             {mutate(func(p obj) { p["score_min_notification"] = 101 }), "score_min_notification"},
		"seuil négatif":               {mutate(func(p obj) { p["score_min_notification"] = -1 }), "score_min_notification"},
		"seuil non entier":            {mutate(func(p obj) { p["score_min_notification"] = "80" }), "score_min_notification"},
		"champ requis absent":         {mutate(func(p obj) { delete(p, "domaines") }), "domaines"},
		"liste de mauvais type":       {mutate(func(p obj) { p["exclusions"] = "commercial" }), "exclusions"},
		"remote_accepte absent":       {mutate(func(p obj) { p["lieux"] = obj{"prioritaires": []string{}} }), "remote_accepte"},
		"élément de liste typé":       {mutate(func(p obj) { p["domaines"] = []any{1} }), ""},
		"null à la place d'une liste": {mutate(func(p obj) { p["technos_plus"] = nil }), ""},
	} {
		t.Run(name, func(t *testing.T) {
			p := e.bad(c, http.MethodPut, profilePath, tc.body, http.StatusUnprocessableEntity)
			fields := errorFields(p)
			if len(fields) == 0 {
				t.Fatalf("errors vide: %v", p)
			}
			if tc.field != "" && !strings.Contains(strings.Join(fields, " "), tc.field) {
				t.Fatalf("champ %q attendu dans %v", tc.field, fields)
			}
		})
	}
	e.bad(c, http.MethodPut, profilePath, "pas du json", http.StatusBadRequest)
	e.bad(c, http.MethodPut, profilePath, "", http.StatusBadRequest)
	if got := e.ok(c, http.MethodGet, profilePath, nil, http.StatusOK); got["score_min_notification"].(float64) != 80 {
		t.Fatalf("un profil invalide ne doit rien changer: %v", got)
	}
}

func TestAgentRuns(t *testing.T) {
	e := newEnv(t)
	c := e.session()

	started := e.ok(c, http.MethodPost, runsPath, obj{"kind": "matin"}, http.StatusCreated)
	id := idOf(started)
	if started["kind"] != "matin" || started["started_at"] == nil || started["finished_at"] != nil || started["status"] != nil {
		t.Fatalf("début: %v", started)
	}
	e.badField(c, http.MethodPost, runsPath, obj{"kind": "nuit"}, "kind")
	e.badField(c, http.MethodPost, runsPath, obj{}, "kind")

	path := pathOf(runsPath, id)
	e.badField(c, http.MethodPatch, path, obj{}, "status")
	e.badField(c, http.MethodPatch, path, obj{"status": "ok", "offers_added": -1}, "offers_added")
	e.badField(c, http.MethodPatch, path, obj{"status": "ok", "sources": obj{"wttj": obj{"seen": 3}}}, "sources.wttj.added")
	e.bad(c, http.MethodPatch, pathOf(runsPath, 999), obj{"status": "ok"}, http.StatusNotFound)

	finished := e.ok(c, http.MethodPatch, path, obj{
		"status": "partiel", "summary": "2 sources sur 3", "offers_added": 4, "error": "timeout",
		"sources": obj{"wttj": obj{"seen": 10, "added": 3}, "apec": obj{"seen": 5, "added": 1}},
	}, http.StatusOK)
	srcs := finished["sources"].(obj)
	if finished["status"] != "partiel" || finished["finished_at"] == nil || finished["offers_added"].(float64) != 4 ||
		finished["summary"] != "2 sources sur 3" || srcs["wttj"].(obj)["added"].(float64) != 3 {
		t.Fatalf("fin: %v", finished)
	}
	e.bad(c, http.MethodPatch, path, obj{"status": "ok"}, http.StatusConflict)

	second := idOf(e.ok(c, http.MethodPost, runsPath, obj{"kind": "soir"}, http.StatusCreated))
	e.ok(c, http.MethodPatch, pathOf(runsPath, second), obj{"status": "ok"}, http.StatusOK)

	list := e.ok(c, http.MethodGet, runsPath, nil, http.StatusOK)
	wantIDs(t, itemIDs(list), second, id)
	soir := e.ok(c, http.MethodGet, runsPath+"?kind=soir", nil, http.StatusOK)
	wantIDs(t, itemIDs(soir), second)
	latest := e.ok(c, http.MethodGet, runsPath+"?limit=1", nil, http.StatusOK)
	wantIDs(t, itemIDs(latest), second)
	e.bad(c, http.MethodGet, runsPath+"?kind=nuit", nil, http.StatusBadRequest)
}

func TestDashboard(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	e.freeze(time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC))

	empty := e.ok(c, http.MethodGet, "/api/v1/dashboard", nil, http.StatusOK)
	if len(empty["new_offers"].([]any)) != 0 || len(empty["due_followups"].([]any)) != 0 ||
		empty["applications_by_status"].(obj)["refus"].(float64) != 0 || empty["offers_by_status"].(obj)["nouvelle"].(float64) != 0 {
		t.Fatalf("tableau vide: %v", empty)
	}

	high := idOf(e.offer(c, obj{"url": "https://example.test/h", "score": 90})["offer"].(obj))
	e.offer(c, obj{"url": "https://example.test/l", "title": "Faible", "company_name": "Low", "score": 79})
	e.offer(c, obj{"url": "https://example.test/n", "title": "Sans score", "company_name": "None"})
	edge := idOf(e.offer(c, obj{"url": "https://example.test/e", "title": "Limite", "company_name": "Edge", "score": 80})["offer"].(obj))
	gone := idOf(e.offer(c, obj{"url": "https://example.test/g", "title": "Écartée", "company_name": "Gone", "score": 99})["offer"].(obj))
	e.ok(c, http.MethodPost, pathOf(offersPath, gone)+"/discard", obj{"reason": "non"}, http.StatusOK)

	company := e.company(c, "Acme")
	mk := func(title, status string, next any) int64 {
		body := obj{"company_id": company, "title": title, "kind": "stage", "status": status}
		if next != nil {
			body["next_action_on"] = next
			body["next_action"] = "relancer"
		}
		return idOf(e.ok(c, http.MethodPost, applicationsPath, body, http.StatusCreated))
	}
	today := mk("aujourd'hui", "envoyee", "2026-12-09")
	late := mk("en retard", "relancee", "2026-12-01")
	mk("demain", "envoyee", "2026-12-10")
	mk("refusée", "refus", "2026-12-01")
	mk("sans réponse", "sans_reponse", "2026-12-01")
	mk("sans date", "envoyee", nil)

	d := e.ok(c, http.MethodGet, "/api/v1/dashboard", nil, http.StatusOK)

	var newIDs []int64
	for _, o := range d["new_offers"].([]any) {
		newIDs = append(newIDs, idOf(o.(obj)))
	}
	wantIDs(t, newIDs, high, edge)

	var dueIDs []int64
	for _, a := range d["due_followups"].([]any) {
		dueIDs = append(dueIDs, idOf(a.(obj)))
	}
	wantIDs(t, dueIDs, late, today)

	apps := d["applications_by_status"].(obj)
	if apps["envoyee"].(float64) != 3 || apps["relancee"].(float64) != 1 || apps["refus"].(float64) != 1 ||
		apps["sans_reponse"].(float64) != 1 || apps["a_postuler"].(float64) != 0 {
		t.Fatalf("applications_by_status: %v", apps)
	}
	offers := d["offers_by_status"].(obj)
	if offers["nouvelle"].(float64) != 4 || offers["ecartee"].(float64) != 1 || offers["retenue"].(float64) != 0 {
		t.Fatalf("offers_by_status: %v", offers)
	}

	prof := validProfile()
	prof["score_min_notification"] = 95
	e.ok(c, http.MethodPut, profilePath, prof, http.StatusOK)
	d = e.ok(c, http.MethodGet, "/api/v1/dashboard", nil, http.StatusOK)
	if got := d["new_offers"].([]any); len(got) != 0 {
		t.Fatalf("seuil du profil à 95: %v", got)
	}
}

func TestDashboardUsesParisDate(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")
	e.ok(c, http.MethodPost, applicationsPath, obj{
		"company_id": company, "title": "t", "kind": "stage", "status": "envoyee", "next_action_on": "2026-12-10",
	}, http.StatusCreated)

	e.freeze(time.Date(2026, 12, 9, 22, 59, 0, 0, time.UTC))
	if d := e.ok(c, http.MethodGet, "/api/v1/dashboard", nil, http.StatusOK); len(d["due_followups"].([]any)) != 0 {
		t.Fatalf("22:59 UTC = 23:59 à Paris, le 9: %v", d["due_followups"])
	}
	e.freeze(time.Date(2026, 12, 9, 23, 0, 0, 0, time.UTC))
	if d := e.ok(c, http.MethodGet, "/api/v1/dashboard", nil, http.StatusOK); len(d["due_followups"].([]any)) != 1 {
		t.Fatalf("23:00 UTC = minuit à Paris, le 10: %v", d["due_followups"])
	}
}

func TestReadyz(t *testing.T) {
	e := newEnv(t)
	rec := e.do(http.MethodGet, "/readyz", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("readyz: %d %s", rec.Code, rec.Body)
	}
}

func TestReadyzDown(t *testing.T) {
	e := newEnv(t)
	pool, err := pgxpool.New(t.Context(), testPool.Config().ConnString())
	if err != nil {
		t.Fatal(err)
	}
	srv, h, err := build(store.NewStore(pool), "")
	if err != nil || srv == nil {
		t.Fatal(err)
	}
	pool.Close()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/readyz", nil))
	wantProblem(t, rec, http.StatusServiceUnavailable)
	if rec := e.do(http.MethodGet, "/readyz", ""); rec.Code != http.StatusOK {
		t.Fatalf("readyz avec base: %d", rec.Code)
	}
}

func TestMetrics(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	e.ok(c, http.MethodGet, companiesPath, nil, http.StatusOK)
	e.bad(c, http.MethodGet, pathOf(companiesPath, 999), nil, http.StatusNotFound)
	e.bad("", http.MethodGet, companiesPath, nil, http.StatusUnauthorized)

	rec := e.do(http.MethodGet, "/metrics", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("metrics: %d", rec.Code)
	}
	body := rec.Body.String()
	for _, want := range []string{
		"# TYPE http_request_duration_seconds histogram",
		`http_request_duration_seconds_bucket{code="200",operation="ListCompanies"`,
		`http_request_duration_seconds_count{code="404",operation="GetCompany"} 1`,
		`http_request_duration_seconds_count{code="401",operation="ListCompanies"} 1`,
		"go_goroutines",
		"process_cpu_seconds_total",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("%q absent des métriques", want)
		}
	}
}

func TestAgentTokenJourney(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	_, secret := e.createToken(c, "offers:read", "offers:write", "profile:read", "runs:write", "applications:read")
	agent := func(method, path string, body any) *httpResult {
		var raw string
		if body != nil {
			raw = mustJSON(t, body)
		}
		rec := e.do(method, path, raw, withBearer(secret))
		return &httpResult{code: rec.Code, body: rec.Body.String()}
	}

	if r := agent(http.MethodGet, profilePath, nil); r.code != http.StatusOK {
		t.Fatalf("profile get: %d %s", r.code, r.body)
	}
	const offerURL = "https://example.test/jobs/agent"
	if r := agent(http.MethodGet, offersPath+"/exists?url="+offerURL, nil); r.code != http.StatusOK || !strings.Contains(r.body, `"exists":false`) {
		t.Fatalf("exists: %d %s", r.code, r.body)
	}
	run := agent(http.MethodPost, runsPath, obj{"kind": "matin"})
	if run.code != http.StatusCreated {
		t.Fatalf("runs start: %d %s", run.code, run.body)
	}
	var started struct {
		ID int64 `json:"id"`
	}
	if err := json.Unmarshal([]byte(run.body), &started); err != nil {
		t.Fatal(err)
	}
	add := obj{"url": offerURL, "title": "Stage DevOps", "company_name": "Acme", "kind": "stage", "source": "labonnealternance", "score": 88}
	if r := agent(http.MethodPost, offersPath, add); r.code != http.StatusCreated || !strings.Contains(r.body, `"created":true`) {
		t.Fatalf("offers add: %d %s", r.code, r.body)
	}
	if r := agent(http.MethodPost, offersPath, add); r.code != http.StatusOK || !strings.Contains(r.body, `"created":false`) {
		t.Fatalf("offers add (2): %d %s", r.code, r.body)
	}
	if r := agent(http.MethodGet, offersPath+"/exists?url="+offerURL, nil); !strings.Contains(r.body, `"exists":true`) {
		t.Fatalf("exists après ajout: %d %s", r.code, r.body)
	}
	if r := agent(http.MethodGet, offersPath+"?status=nouvelle&min_score=0&sort=recent", nil); r.code != http.StatusOK || !strings.Contains(r.body, "Stage DevOps") {
		t.Fatalf("offers list: %d %s", r.code, r.body)
	}
	finish := obj{"status": "ok", "summary": "1 offre", "offers_added": 1, "sources": obj{"labonnealternance": obj{"seen": 4, "added": 1}}}
	if r := agent(http.MethodPatch, pathOf(runsPath, started.ID), finish); r.code != http.StatusOK {
		t.Fatalf("runs finish: %d %s", r.code, r.body)
	}
	if r := agent(http.MethodGet, applicationsPath, nil); r.code != http.StatusOK {
		t.Fatalf("applications:read: %d %s", r.code, r.body)
	}

	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, companiesPath},
		{http.MethodPost, companiesPath},
		{http.MethodGet, contactsPath},
		{http.MethodGet, interactionsPath},
		{http.MethodPost, applicationsPath},
		{http.MethodPatch, applicationsPath + "/1/status"},
		{http.MethodPost, offersPath + "/1/retain"},
		{http.MethodPost, offersPath + "/1/discard"},
		{http.MethodGet, "/api/v1/dashboard"},
		{http.MethodGet, runsPath},
		{http.MethodPut, profilePath},
		{http.MethodGet, "/api/v1/tokens"},
	} {
		wantProblem(t, e.do(tc.method, tc.path, "{}", withBearer(secret)), http.StatusForbidden)
	}
}

type httpResult struct {
	code int
	body string
}
