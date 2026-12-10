package server

import (
	"net/http"
	"testing"
)

const (
	sourcesPath     = "/api/v1/sources"
	runRequestsPath = "/api/v1/runs/requests"
)

func slugs(list obj) []string {
	var out []string
	for _, it := range list["items"].([]any) {
		out = append(out, it.(obj)["slug"].(string))
	}
	return out
}

func TestSourcesSeedAndList(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	list := e.ok(c, http.MethodGet, sourcesPath, nil, http.StatusOK)
	want := []string{"labonnealternance", "france_travail", "wttj", "hellowork", "apec", "site_entreprise"}
	got := slugs(list)
	if len(got) != len(want) {
		t.Fatalf("slugs = %v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("slugs = %v, attendu %v", got, want)
		}
	}
	last := list["items"].([]any)[5].(obj)
	if _, has := last["url"]; has || last["name"] != "Site de l’entreprise" || last["position"] != float64(6) {
		t.Fatalf("site_entreprise: %v", last)
	}

	_, secret := e.createToken(c, "profile:read")
	e.ok(c, http.MethodPatch, pathOf(sourcesPath, idOf(list["items"].([]any)[0].(obj))), obj{"enabled": false}, http.StatusOK)
	rec := e.do(http.MethodGet, sourcesPath+"?enabled=true", "", withBearer(secret))
	if rec.Code != http.StatusOK {
		t.Fatalf("lecture avec profile:read: %d %s", rec.Code, rec.Body)
	}
	enabled := decodeObj(t, rec)
	if n := len(enabled["items"].([]any)); n != 5 || slugs(enabled)[0] != "france_travail" {
		t.Fatalf("enabled=true: %v", slugs(enabled))
	}
	_, other := e.createToken(c, "offers:read")
	wantProblem(t, e.do(http.MethodGet, sourcesPath, "", withBearer(other)), http.StatusForbidden)
}

func TestSourcesCreate(t *testing.T) {
	e := newEnv(t)
	c := e.session()

	s := e.ok(c, http.MethodPost, sourcesPath, obj{"name": "  Jobteaser – Été 2027 !  ", "url": "https://www.jobteaser.com/fr", "notes": "n"}, http.StatusCreated)
	if s["slug"] != "jobteaser_ete_2027" || s["position"] != float64(7) || s["enabled"] != true || s["name"] != "Jobteaser – Été 2027 !" {
		t.Fatalf("source dérivée: %v", s)
	}
	custom := e.ok(c, http.MethodPost, sourcesPath, obj{"name": "École", "slug": "ecole_x", "enabled": false}, http.StatusCreated)
	if custom["slug"] != "ecole_x" || custom["enabled"] != false || custom["position"] != float64(8) {
		t.Fatalf("source avec slug: %v", custom)
	}
	e.bad(c, http.MethodPost, sourcesPath, obj{"name": "Autre", "slug": "wttj"}, http.StatusConflict)
	e.bad(c, http.MethodPost, sourcesPath, obj{"name": "jobteaser: été 2027"}, http.StatusConflict)
	e.badField(c, http.MethodPost, sourcesPath, obj{"name": "x", "url": "jobteaser.com"}, "url")
	e.badField(c, http.MethodPost, sourcesPath, obj{"name": "x", "url": "ftp://jobteaser.com"}, "url")
	e.badField(c, http.MethodPost, sourcesPath, obj{"name": "x", "slug": "Pas Bon"}, "slug")
	e.badField(c, http.MethodPost, sourcesPath, obj{"name": "!!!"}, "slug")
	e.badField(c, http.MethodPost, sourcesPath, obj{"name": ""}, "name")
	e.badField(c, http.MethodPost, sourcesPath, obj{"name": "   "}, "name")
	e.badField(c, http.MethodPost, sourcesPath, obj{}, "name")
}

func TestSourcesUpdateDelete(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	list := e.ok(c, http.MethodGet, sourcesPath, nil, http.StatusOK)
	first := list["items"].([]any)[0].(obj)
	path := pathOf(sourcesPath, idOf(first))

	up := e.ok(c, http.MethodPatch, path, obj{"name": "LBA", "enabled": false, "position": 10, "notes": "", "slug": "autre"}, http.StatusOK)
	if up["slug"] != "labonnealternance" || up["name"] != "LBA" || up["enabled"] != false || up["position"] != float64(10) {
		t.Fatalf("patch: %v", up)
	}
	if _, has := up["notes"]; has || up["url"] != first["url"] {
		t.Fatalf("notes vidées, url conservée: %v", up)
	}
	cleared := e.ok(c, http.MethodPatch, path, obj{"url": ""}, http.StatusOK)
	if _, has := cleared["url"]; has {
		t.Fatalf("url vidée: %v", cleared)
	}
	e.badField(c, http.MethodPatch, path, obj{"url": "pas-une-url"}, "url")
	e.badField(c, http.MethodPatch, path, obj{"name": ""}, "name")
	e.bad(c, http.MethodPatch, pathOf(sourcesPath, 999), obj{"name": "x"}, http.StatusNotFound)

	e.ok(c, http.MethodDelete, path, nil, http.StatusNoContent)
	e.bad(c, http.MethodDelete, path, nil, http.StatusNotFound)
}

func TestSourcesWritesRequireSession(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	_, secret := e.createToken(c, "profile:read", "runs:write")
	for _, tc := range []struct{ method, path string }{
		{http.MethodPost, sourcesPath},
		{http.MethodPatch, sourcesPath + "/1"},
		{http.MethodDelete, sourcesPath + "/1"},
		{http.MethodPost, runRequestsPath},
		{http.MethodGet, runRequestsPath + "/latest"},
	} {
		wantProblem(t, e.do(tc.method, tc.path, "{}", withBearer(secret)), http.StatusForbidden)
		wantProblem(t, e.do(tc.method, tc.path, "{}"), http.StatusUnauthorized)
	}
}

func TestRunRequests(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	_, secret := e.createToken(c, "runs:write")
	_, noScope := e.createToken(c, "profile:read")
	claim := func() obj {
		rec := e.do(http.MethodPost, runRequestsPath+"/claim", "", withBearer(secret))
		if rec.Code != http.StatusOK {
			t.Fatalf("claim: %d %s", rec.Code, rec.Body)
		}
		return decodeObj(t, rec)
	}

	e.bad(c, http.MethodGet, runRequestsPath+"/latest", nil, http.StatusNotFound)
	if got := claim(); got["claimed"] != false || got["id"] != nil {
		t.Fatalf("claim sans demande: %v", got)
	}

	first := e.ok(c, http.MethodPost, runRequestsPath, nil, http.StatusCreated)
	if first["claimed_at"] != nil || first["requested_at"] == nil {
		t.Fatalf("demande: %v", first)
	}
	again := e.ok(c, http.MethodPost, runRequestsPath, nil, http.StatusOK)
	if idOf(again) != idOf(first) {
		t.Fatalf("une seule demande en attente: %v / %v", first, again)
	}
	latest := e.ok(c, http.MethodGet, runRequestsPath+"/latest", nil, http.StatusOK)
	if idOf(latest) != idOf(first) || latest["claimed_at"] != nil {
		t.Fatalf("latest: %v", latest)
	}

	wantProblem(t, e.do(http.MethodPost, runRequestsPath+"/claim", "", withBearer(noScope)), http.StatusForbidden)
	wantProblem(t, e.do(http.MethodPost, runRequestsPath+"/claim", ""), http.StatusUnauthorized)

	if got := claim(); got["claimed"] != true || got["id"] != first["id"] {
		t.Fatalf("claim: %v", got)
	}
	if got := claim(); got["claimed"] != false {
		t.Fatalf("second claim: %v", got)
	}
	done := e.ok(c, http.MethodGet, runRequestsPath+"/latest", nil, http.StatusOK)
	if done["claimed_at"] == nil {
		t.Fatalf("latest après claim: %v", done)
	}
	next := e.ok(c, http.MethodPost, runRequestsPath, nil, http.StatusCreated)
	if idOf(next) == idOf(first) {
		t.Fatalf("nouvelle demande attendue: %v", next)
	}
}
