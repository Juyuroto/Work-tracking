package server

import (
	"net/http"
	"net/url"
	"strings"
	"testing"
)

const offersPath = "/api/v1/offers"

func TestUpsertOfferTwiceKeepsOneRow(t *testing.T) {
	e := newEnv(t)
	c := e.session()

	first := e.ok(c, http.MethodPost, offersPath, obj{
		"url": "https://example.test/jobs/1", "title": "Stage réseau", "company_name": "Acme", "kind": "stage", "source": "manuel",
		"city": "Bordeaux", "score": 40, "tech": []string{"Linux"}, "level": "Bac+3",
	}, http.StatusCreated)
	if first["created"] != true {
		t.Fatalf("première fois: %v", first)
	}
	offer := first["offer"].(obj)
	id := idOf(offer)
	if offer["status"] != "nouvelle" || offer["found_at"] == nil || offer["fingerprint"] == "" || offer["level"] != "Bac+3" {
		t.Fatalf("offre créée: %v", offer)
	}
	if got := e.ok(c, http.MethodGet, pathOf(offersPath, id), nil, http.StatusOK); got["level"] != "Bac+3" {
		t.Fatalf("level en lecture: %v", got)
	}
	if list := e.ok(c, http.MethodGet, offersPath, nil, http.StatusOK); list["items"].([]any)[0].(obj)["level"] != "Bac+3" {
		t.Fatalf("level en liste: %v", list)
	}

	second := e.ok(c, http.MethodPost, offersPath, obj{
		"url": "https://EXAMPLE.test/jobs/1/?utm_source=x#frag", "title": "Stage réseau v2", "company_name": "Acme", "kind": "stage",
		"source": "wttj", "score": 85, "score_reason": "bon match", "level": "Bac+3 à Bac+5",
	}, http.StatusOK)
	if second["created"] != false {
		t.Fatalf("deuxième fois: %v", second)
	}
	updated := second["offer"].(obj)
	if idOf(updated) != id || updated["title"] != "Stage réseau v2" || updated["score"].(float64) != 85 || updated["source"] != "wttj" || updated["level"] != "Bac+3 à Bac+5" {
		t.Fatalf("mise à jour: %v", updated)
	}
	if updated["url"] != "https://example.test/jobs/1" || updated["city"] != "Bordeaux" {
		t.Fatalf("url normalisée et champs non fournis conservés: %v", updated)
	}

	list := e.ok(c, http.MethodGet, offersPath, nil, http.StatusOK)
	wantIDs(t, itemIDs(list), id)
}

func TestCreateOfferLevelTooLong(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	e.badField(c, http.MethodPost, offersPath, obj{
		"url": "https://example.test/jobs/1", "title": "Stage réseau", "company_name": "Acme", "kind": "stage", "source": "manuel",
		"level": strings.Repeat("x", 51),
	}, "level")
}

func TestUpsertOfferSameFingerprintOtherURL(t *testing.T) {
	e := newEnv(t)
	c := e.session()

	first := e.offer(c, obj{"city": "Bordeaux"})
	again := e.ok(c, http.MethodPost, offersPath, obj{
		"url": "https://autre-site.test/annonce/42", "title": "  STAGE  réseau ", "company_name": "ACME", "kind": "stage",
		"source": "france_travail", "city": "bordeaux",
	}, http.StatusOK)
	if again["created"] != false || idOf(again["offer"].(obj)) != idOf(first["offer"].(obj)) {
		t.Fatalf("même offre sur un autre site: %v", again)
	}
	if got := again["offer"].(obj)["url"]; got != "https://example.test/jobs/1" {
		t.Fatalf("l'url d'origine est conservée: %v", got)
	}
	wantIDs(t, itemIDs(e.ok(c, http.MethodGet, offersPath, nil, http.StatusOK)), idOf(first["offer"].(obj)))
}

func TestUpsertOfferNeverTouchesStatus(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	id := idOf(e.offer(c, nil)["offer"].(obj))
	e.ok(c, http.MethodPost, pathOf(offersPath, id)+"/discard", obj{"reason": "trop loin"}, http.StatusOK)

	again := e.offer(c, obj{"score": 90})["offer"].(obj)
	if again["status"] != "ecartee" || again["discard_reason"] != "trop loin" {
		t.Fatalf("status et discard_reason intouchés: %v", again)
	}
}

func TestUpsertOfferValidation(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	base := func(k string, v any) obj {
		b := obj{"url": "https://example.test/o", "title": "t", "company_name": "c", "kind": "stage", "source": "manuel"}
		b[k] = v
		return b
	}
	e.badField(c, http.MethodPost, offersPath, obj{"title": "t"}, "url")
	e.badField(c, http.MethodPost, offersPath, base("score", 101), "score")
	e.badField(c, http.MethodPost, offersPath, base("score", -1), "score")
	e.badField(c, http.MethodPost, offersPath, base("kind", "cdi"), "kind")
	e.badField(c, http.MethodPost, offersPath, base("remote", "parfois"), "remote")
	e.badField(c, http.MethodPost, offersPath, base("duration_months", -2), "duration_months")
	e.badField(c, http.MethodPost, offersPath, base("published_on", "bientôt"), "published_on")
	e.badField(c, http.MethodPost, offersPath, base("title", ""), "title")
	e.badField(c, http.MethodPost, offersPath, base("url", "ftp://example.test/o"), "url")
	e.badField(c, http.MethodPost, offersPath, base("url", "pas une url"), "url")
	e.bad(c, http.MethodPost, offersPath, "[1,2", http.StatusBadRequest)
	e.bad(c, http.MethodPost, offersPath, "", http.StatusBadRequest)
}

func TestOfferExistsNormalizesURL(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	id := idOf(e.offer(c, obj{"url": "https://Example.test:443/jobs/1/?b=2&utm_campaign=z&a=1#top"})["offer"].(obj))

	for _, raw := range []string{
		"https://example.test/jobs/1?a=1&b=2",
		"HTTPS://EXAMPLE.TEST/jobs/1/?utm_source=mail&b=2&a=1&gclid=abc",
	} {
		res := e.ok(c, http.MethodGet, offersPath+"/exists?url="+url.QueryEscape(raw), nil, http.StatusOK)
		if res["exists"] != true || idOf(res["offer"].(obj)) != id {
			t.Fatalf("%s: %v", raw, res)
		}
	}
	missing := e.ok(c, http.MethodGet, offersPath+"/exists?url="+url.QueryEscape("https://example.test/autre"), nil, http.StatusOK)
	if missing["exists"] != false || missing["offer"] != nil {
		t.Fatalf("absente: %v", missing)
	}
	e.bad(c, http.MethodGet, offersPath+"/exists?url="+url.QueryEscape("ftp://example.test/x"), nil, http.StatusBadRequest)
	e.bad(c, http.MethodGet, offersPath+"/exists", nil, http.StatusBadRequest)
}

func TestOfferGetAndPatch(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	id := idOf(e.offer(c, obj{"score": 50, "tech": []string{"Go", "Linux"}, "city": "Bordeaux"})["offer"].(obj))
	path := pathOf(offersPath, id)

	got := e.ok(c, http.MethodGet, path, nil, http.StatusOK)
	if got["title"] != "Stage réseau" || len(got["tech"].([]any)) != 2 {
		t.Fatalf("lecture: %v", got)
	}

	patched := e.ok(c, http.MethodPatch, path, obj{"score": 77, "score_reason": "ok", "status": "retenue", "discard_reason": "x"}, http.StatusOK)
	if patched["score"].(float64) != 77 || patched["score_reason"] != "ok" || patched["title"] != "Stage réseau" || patched["city"] != "Bordeaux" {
		t.Fatalf("patch partiel: %v", patched)
	}
	if patched["status"] != "nouvelle" || patched["discard_reason"] != nil {
		t.Fatalf("patch ne touche pas status ni discard_reason: %v", patched)
	}

	cleared := e.ok(c, http.MethodPatch, path, obj{"tech": []string{}}, http.StatusOK)
	if len(cleared["tech"].([]any)) != 0 {
		t.Fatalf("tech vidé: %v", cleared)
	}

	e.badField(c, http.MethodPatch, path, obj{"score": 500}, "score")
	e.badField(c, http.MethodPatch, path, obj{"title": ""}, "title")
	e.badField(c, http.MethodPatch, path, obj{"level": strings.Repeat("x", 51)}, "level")
	e.bad(c, http.MethodPatch, pathOf(offersPath, 999), obj{"score": 1}, http.StatusNotFound)
	e.bad(c, http.MethodGet, pathOf(offersPath, 999), nil, http.StatusNotFound)
}

func TestRetainOffer(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	first := idOf(e.offer(c, obj{"company_name": "Acme", "city": "Bordeaux"})["offer"].(obj))
	second := idOf(e.offer(c, obj{"url": "https://example.test/jobs/2", "title": "Alternance", "company_name": "ACME", "kind": "alternance"})["offer"].(obj))

	res := e.ok(c, http.MethodPost, pathOf(offersPath, first)+"/retain", nil, http.StatusCreated)
	offer, app := res["offer"].(obj), res["application"].(obj)
	if offer["status"] != "retenue" || app["status"] != "a_postuler" || app["title"] != "Stage réseau" ||
		app["kind"] != "stage" || int64(app["offer_id"].(float64)) != first || app["url"] != "https://example.test/jobs/1" {
		t.Fatalf("retain: %v", res)
	}
	companyID := int64(app["company_id"].(float64))
	company := e.ok(c, http.MethodGet, pathOf(companiesPath, companyID), nil, http.StatusOK)
	if company["name"] != "Acme" || company["city"] != "Bordeaux" {
		t.Fatalf("entreprise créée: %v", company)
	}

	res2 := e.ok(c, http.MethodPost, pathOf(offersPath, second)+"/retain", nil, http.StatusCreated)
	if int64(res2["application"].(obj)["company_id"].(float64)) != companyID {
		t.Fatalf("entreprise réutilisée (insensible à la casse): %v", res2)
	}
	wantIDs(t, itemIDs(e.ok(c, http.MethodGet, companiesPath, nil, http.StatusOK)), companyID)

	e.bad(c, http.MethodPost, pathOf(offersPath, first)+"/retain", nil, http.StatusConflict)
	e.bad(c, http.MethodPost, pathOf(offersPath, 999)+"/retain", nil, http.StatusNotFound)
}

func TestDiscardOffer(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	id := idOf(e.offer(c, nil)["offer"].(obj))
	path := pathOf(offersPath, id) + "/discard"

	e.badField(c, http.MethodPost, path, obj{}, "reason")
	e.badField(c, http.MethodPost, path, obj{"reason": ""}, "reason")
	e.badField(c, http.MethodPost, path, obj{"reason": "   "}, "reason")

	done := e.ok(c, http.MethodPost, path, obj{"reason": "salaire trop bas"}, http.StatusOK)
	if done["status"] != "ecartee" || done["discard_reason"] != "salaire trop bas" {
		t.Fatalf("discard: %v", done)
	}
	e.bad(c, http.MethodPost, path, obj{"reason": "encore"}, http.StatusConflict)
	e.bad(c, http.MethodPost, pathOf(offersPath, id)+"/retain", nil, http.StatusConflict)
	e.bad(c, http.MethodPost, pathOf(offersPath, 999)+"/discard", obj{"reason": "x"}, http.StatusNotFound)
}

func TestExpireOfferWithToken(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	_, writer := e.createToken(c, "offers:write")
	_, reader := e.createToken(c, "offers:read")
	id := idOf(e.offer(c, nil)["offer"].(obj))
	path := pathOf(offersPath, id) + "/expire"

	wantProblem(t, e.do(http.MethodPost, path, "", withBearer(reader)), http.StatusForbidden)
	rec := e.do(http.MethodPost, path, "", withBearer(writer))
	if rec.Code != http.StatusOK || decodeObj(t, rec)["status"] != "expiree" {
		t.Fatalf("expire: %d %s", rec.Code, rec.Body)
	}
	wantProblem(t, e.do(http.MethodPost, path, "", withBearer(writer)), http.StatusConflict)
	wantProblem(t, e.do(http.MethodPost, pathOf(offersPath, 999)+"/expire", "", withBearer(writer)), http.StatusNotFound)
}

func scoredOffers(t *testing.T, e *env, c string) []int64 {
	t.Helper()
	var ids []int64
	for i, sc := range []any{90, nil, 90, 50, 70} {
		extra := obj{"url": "https://example.test/o/" + formatID(int64(i)), "title": "Offre " + formatID(int64(i)), "company_name": "Co" + formatID(int64(i))}
		if sc != nil {
			extra["score"] = sc
		}
		ids = append(ids, idOf(e.offer(c, extra)["offer"].(obj)))
	}
	return ids
}

func TestListOffersSortScorePaginates(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	ids := scoredOffers(t, e, c)

	want := []int64{ids[2], ids[0], ids[4], ids[3], ids[1]}
	all, _ := e.walk(c, offersPath, 50)
	wantIDs(t, all, want...)
	paged, pages := e.walk(c, offersPath+"?sort=score", 2)
	wantIDs(t, paged, want...)
	if pages != 3 {
		t.Fatalf("pages = %d", pages)
	}
	paged, _ = e.walk(c, offersPath, 1)
	wantIDs(t, paged, want...)
}

func TestListOffersSortRecentPaginates(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	ids := scoredOffers(t, e, c)
	e.ok(c, http.MethodPatch, pathOf(offersPath, ids[1]), obj{"score": 10}, http.StatusOK)
	e.ok(c, http.MethodPatch, pathOf(offersPath, ids[3]), obj{"score": 11}, http.StatusOK)

	want := []int64{ids[3], ids[1], ids[4], ids[2], ids[0]}
	all, _ := e.walk(c, offersPath+"?sort=recent", 50)
	wantIDs(t, all, want...)
	paged, pages := e.walk(c, offersPath+"?sort=recent", 2)
	wantIDs(t, paged, want...)
	if pages != 3 {
		t.Fatalf("pages = %d", pages)
	}

	page := e.ok(c, http.MethodGet, offersPath+"?sort=recent&limit=1", nil, http.StatusOK)
	e.bad(c, http.MethodGet, offersPath+"?sort=score&cursor="+page["next_cursor"].(string), nil, http.StatusBadRequest)
	page = e.ok(c, http.MethodGet, offersPath+"?sort=score&limit=1", nil, http.StatusOK)
	e.bad(c, http.MethodGet, offersPath+"?sort=recent&cursor="+page["next_cursor"].(string), nil, http.StatusBadRequest)
	e.bad(c, http.MethodGet, offersPath+"?sort=hasard", nil, http.StatusBadRequest)
}

func TestListOffersFilters(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	a := idOf(e.offer(c, obj{"url": "https://example.test/a", "title": "Admin systèmes", "company_name": "Alpha", "score": 80})["offer"].(obj))
	b := idOf(e.offer(c, obj{"url": "https://example.test/b", "title": "DevOps", "company_name": "Beta", "kind": "alternance", "score": 30})["offer"].(obj))
	d := idOf(e.offer(c, obj{"url": "https://example.test/d", "title": "Réseau 100%", "company_name": "Delta"})["offer"].(obj))
	e.ok(c, http.MethodPost, pathOf(offersPath, d)+"/discard", obj{"reason": "non"}, http.StatusOK)

	for _, tc := range []struct {
		query string
		want  []int64
	}{
		{"?status=nouvelle", []int64{a, b}},
		{"?status=ecartee", []int64{d}},
		{"?kind=alternance", []int64{b}},
		{"?min_score=50", []int64{a}},
		{"?min_score=0", []int64{a, b}},
		{"?q=devops", []int64{b}},
		{"?q=ALPHA", []int64{a}},
		{"?q=" + url.QueryEscape("100%"), []int64{d}},
		{"?q=" + url.QueryEscape("%"), []int64{d}},
		{"?status=nouvelle&kind=stage&min_score=10", []int64{a}},
	} {
		got := itemIDs(e.ok(c, http.MethodGet, offersPath+tc.query, nil, http.StatusOK))
		wantIDs(t, got, tc.want...)
	}
	e.bad(c, http.MethodGet, offersPath+"?min_score=101", nil, http.StatusBadRequest)
	e.bad(c, http.MethodGet, offersPath+"?status=inconnu", nil, http.StatusBadRequest)
}
