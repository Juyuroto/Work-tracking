package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"
)

type obj = map[string]any

func (e *env) freeze(at time.Time) {
	e.srv.now = func() time.Time { return at }
}

func (e *env) call(cookie, method, path string, body any) *httptest.ResponseRecorder {
	e.t.Helper()
	var raw string
	switch b := body.(type) {
	case nil:
	case string:
		raw = b
	default:
		j, err := json.Marshal(b)
		if err != nil {
			e.t.Fatal(err)
		}
		raw = string(j)
	}
	return e.do(method, path, raw, withCookie(cookie))
}

func decodeObj(t *testing.T, rec *httptest.ResponseRecorder) obj {
	t.Helper()
	if rec.Body.Len() == 0 {
		return nil
	}
	var o obj
	if err := json.Unmarshal(rec.Body.Bytes(), &o); err != nil {
		t.Fatalf("corps illisible: %s (%v)", rec.Body, err)
	}
	return o
}

func (e *env) ok(cookie, method, path string, body any, status int) obj {
	e.t.Helper()
	rec := e.call(cookie, method, path, body)
	if rec.Code != status {
		e.t.Fatalf("%s %s: %d, attendu %d (%s)", method, path, rec.Code, status, rec.Body)
	}
	return decodeObj(e.t, rec)
}

func (e *env) bad(cookie, method, path string, body any, status int) obj {
	e.t.Helper()
	rec := e.call(cookie, method, path, body)
	wantProblem(e.t, rec, status)
	return decodeObj(e.t, rec)
}

func (e *env) badField(cookie, method, path string, body any, field string) {
	e.t.Helper()
	p := e.bad(cookie, method, path, body, http.StatusUnprocessableEntity)
	if !slices.Contains(errorFields(p), field) {
		e.t.Fatalf("champ %q absent de errors: %v", field, p)
	}
}

func errorFields(p obj) []string {
	var out []string
	errs, _ := p["errors"].([]any)
	for _, x := range errs {
		if m, ok := x.(obj); ok {
			out = append(out, m["field"].(string))
		}
	}
	return out
}

func idOf(o obj) int64 { return int64(o["id"].(float64)) }

func pathOf(base string, id int64) string { return base + "/" + formatID(id) }

func formatID(id int64) string { return strconv.FormatInt(id, 10) }

func itemIDs(page obj) []int64 {
	var ids []int64
	for _, it := range page["items"].([]any) {
		ids = append(ids, idOf(it.(obj)))
	}
	return ids
}

func (e *env) walk(cookie, path string, limit int) (ids []int64, pages int) {
	e.t.Helper()
	sep := "?"
	if strings.Contains(path, "?") {
		sep = "&"
	}
	next := ""
	for {
		u := path + sep + "limit=" + formatID(int64(limit))
		if next != "" {
			u += "&cursor=" + next
		}
		page := e.ok(cookie, http.MethodGet, u, nil, http.StatusOK)
		ids = append(ids, itemIDs(page)...)
		pages++
		next, _ = page["next_cursor"].(string)
		if next == "" {
			return ids, pages
		}
		if pages > 100 {
			e.t.Fatal("pagination sans fin")
		}
	}
}

func wantIDs(t *testing.T, got []int64, want ...int64) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Fatalf("ids = %v, attendu %v", got, want)
	}
}

func (e *env) session() string {
	e.t.Helper()
	return e.login()
}

func (e *env) company(cookie, name string) int64 {
	e.t.Helper()
	return idOf(e.ok(cookie, http.MethodPost, "/api/v1/companies", obj{"name": name}, http.StatusCreated))
}

func (e *env) application(cookie string, companyID int64, title string) obj {
	e.t.Helper()
	return e.ok(cookie, http.MethodPost, "/api/v1/applications",
		obj{"company_id": companyID, "title": title, "kind": "stage"}, http.StatusCreated)
}

func (e *env) offer(cookie string, extra obj) obj {
	e.t.Helper()
	body := obj{"url": "https://example.test/jobs/1", "title": "Stage réseau", "company_name": "Acme", "kind": "stage", "source": "manuel"}
	for k, v := range extra {
		body[k] = v
	}
	rec := e.call(cookie, http.MethodPost, "/api/v1/offers", body)
	if rec.Code != http.StatusCreated && rec.Code != http.StatusOK {
		e.t.Fatalf("offre: %d %s", rec.Code, rec.Body)
	}
	return decodeObj(e.t, rec)
}
