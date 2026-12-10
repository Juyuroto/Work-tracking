package server

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
)

func TestTokenLifecycle(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()

	rec := e.do(http.MethodPost, "/api/v1/tokens", `{"name":"agent","scopes":["offers:write","offers:read","offers:read"]}`, withCookie(cookie))
	if rec.Code != http.StatusCreated {
		t.Fatalf("création: %d %s", rec.Code, rec.Body)
	}
	var created struct {
		Token struct {
			ID     int64    `json:"id"`
			Scopes []string `json:"scopes"`
		} `json:"token"`
		Secret string `json:"secret"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(created.Secret, "wt_") || len(created.Secret) != 3+43 {
		t.Fatalf("secret = %q", created.Secret)
	}
	if strings.Join(created.Token.Scopes, ",") != "offers:read,offers:write" {
		t.Fatalf("scopes = %v", created.Token.Scopes)
	}

	list := e.do(http.MethodGet, "/api/v1/tokens", "", withCookie(cookie))
	if list.Code != http.StatusOK || strings.Contains(list.Body.String(), created.Secret) ||
		strings.Contains(list.Body.String(), "secret") || strings.Contains(list.Body.String(), "token_hash") {
		t.Fatalf("liste: %d %s", list.Code, list.Body)
	}
	if !strings.Contains(list.Body.String(), `"next_cursor":null`) {
		t.Fatalf("next_cursor attendu null: %s", list.Body)
	}

	if rec := e.do(http.MethodGet, "/api/v1/offers", "", withBearer(created.Secret)); rec.Code != http.StatusOK {
		t.Fatalf("jeton valide: %d %s", rec.Code, rec.Body)
	}
	revoke := e.do(http.MethodDelete, "/api/v1/tokens/"+strconv.FormatInt(created.Token.ID, 10), "", withCookie(cookie))
	if revoke.Code != http.StatusNoContent {
		t.Fatalf("révocation: %d %s", revoke.Code, revoke.Body)
	}
	wantProblem(t, e.do(http.MethodGet, "/api/v1/offers", "", withBearer(created.Secret)), http.StatusUnauthorized)

	list = e.do(http.MethodGet, "/api/v1/tokens", "", withCookie(cookie))
	if !strings.Contains(list.Body.String(), "revoked_at") || !strings.Contains(list.Body.String(), "last_used_at") {
		t.Fatalf("la liste doit montrer revoked_at et last_used_at: %s", list.Body)
	}
	wantProblem(t, e.do(http.MethodDelete, "/api/v1/tokens/999", "", withCookie(cookie)), http.StatusNotFound)
}

func TestTokenListPagination(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	for range 3 {
		e.createToken(cookie, "offers:read")
	}
	page := e.do(http.MethodGet, "/api/v1/tokens?limit=2", "", withCookie(cookie))
	var p struct {
		Items []struct {
			ID int64 `json:"id"`
		} `json:"items"`
		NextCursor *string `json:"next_cursor"`
	}
	if err := json.Unmarshal(page.Body.Bytes(), &p); err != nil || len(p.Items) != 2 || p.NextCursor == nil {
		t.Fatalf("page 1: %s (%v)", page.Body, err)
	}
	page = e.do(http.MethodGet, "/api/v1/tokens?limit=2&cursor="+*p.NextCursor, "", withCookie(cookie))
	var p2 struct {
		Items []struct {
			ID int64 `json:"id"`
		} `json:"items"`
		NextCursor *string `json:"next_cursor"`
	}
	if err := json.Unmarshal(page.Body.Bytes(), &p2); err != nil || len(p2.Items) != 1 || p2.NextCursor != nil {
		t.Fatalf("page 2: %s (%v)", page.Body, err)
	}
	if p2.Items[0].ID <= p.Items[1].ID {
		t.Fatalf("ordre: %d après %d", p2.Items[0].ID, p.Items[1].ID)
	}
	wantProblem(t, e.do(http.MethodGet, "/api/v1/tokens?cursor=%25%25", "", withCookie(cookie)), http.StatusBadRequest)
	wantProblem(t, e.do(http.MethodGet, "/api/v1/tokens?limit=0", "", withCookie(cookie)), http.StatusBadRequest)
}

func TestCreateTokenValidation(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	for name, body := range map[string]string{
		"scope inconnu": `{"name":"x","scopes":["admin"]}`,
		"sans scope":    `{"name":"x","scopes":[]}`,
		"nom vide":      `{"name":"","scopes":["offers:read"]}`,
	} {
		t.Run(name, func(t *testing.T) {
			rec := e.do(http.MethodPost, "/api/v1/tokens", body, withCookie(cookie))
			wantProblem(t, rec, http.StatusUnprocessableEntity)
			if !strings.Contains(rec.Body.String(), `"errors"`) {
				t.Fatalf("errors manquant: %s", rec.Body)
			}
		})
	}
}

func TestScopes(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	_, readOnly := e.createToken(cookie, "offers:read")
	_, writer := e.createToken(cookie, "offers:write")
	const offer = `{"url":"https://example.test/o","title":"t","company_name":"c","kind":"stage","source":"manuel"}`

	wantProblem(t, e.do(http.MethodPost, "/api/v1/offers", offer), http.StatusUnauthorized)
	wantProblem(t, e.do(http.MethodPost, "/api/v1/offers", offer, withBearer("wt_inconnu")), http.StatusUnauthorized)
	wantProblem(t, e.do(http.MethodPost, "/api/v1/offers", offer, withBearer(readOnly)), http.StatusForbidden)
	wantProblem(t, e.do(http.MethodPost, "/api/v1/offers", "pas du json", withBearer(readOnly)), http.StatusForbidden)
	if rec := e.do(http.MethodPost, "/api/v1/offers", offer, withBearer(writer)); rec.Code != http.StatusCreated {
		t.Fatalf("écriture avec offers:write: %d %s", rec.Code, rec.Body)
	}
	if rec := e.do(http.MethodPost, "/api/v1/offers", offer, withCookie(cookie)); rec.Code != http.StatusOK {
		t.Fatalf("écriture en session: %d %s", rec.Code, rec.Body)
	}
	if rec := e.do(http.MethodGet, "/api/v1/offers", "", withBearer(readOnly)); rec.Code != http.StatusOK {
		t.Fatalf("lecture avec offers:read: %d %s", rec.Code, rec.Body)
	}
}

func TestBearerOnSessionOnlyRoutes(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	_, secret := e.createToken(cookie, "offers:read", "offers:write", "profile:read", "runs:write", "applications:read")

	wantProblem(t, e.do(http.MethodGet, "/api/v1/tokens", "", withBearer(secret)), http.StatusForbidden)
	wantProblem(t, e.do(http.MethodPost, "/api/v1/tokens", `{"name":"x","scopes":["offers:read"]}`, withBearer(secret)), http.StatusForbidden)
	wantProblem(t, e.do(http.MethodGet, "/api/v1/auth/me", "", withBearer(secret)), http.StatusForbidden)
	wantProblem(t, e.do(http.MethodPost, "/api/v1/offers/1/retain", "", withBearer(secret)), http.StatusForbidden)
	wantProblem(t, e.do(http.MethodGet, "/api/v1/dashboard", "", withBearer(secret)), http.StatusForbidden)
	wantProblem(t, e.do(http.MethodPost, "/api/v1/auth/logout", "", withBearer(secret)), http.StatusForbidden)
}

func TestLoginIsPublic(t *testing.T) {
	e := newEnv(t)
	if rec := e.do(http.MethodPost, "/api/v1/auth/login", loginBody); rec.Code != http.StatusOK {
		t.Fatalf("login: %d", rec.Code)
	}
}

func TestUnknownRouteIsProblem(t *testing.T) {
	e := newEnv(t)
	wantProblem(t, e.do(http.MethodGet, "/api/v1/nope", ""), http.StatusNotFound)
}

func TestBearerWithEmptyScopesIsRefused(t *testing.T) {
	e := newEnv(t)
	_, secret := e.createToken(e.login(), "offers:read")
	reached := false
	h := e.srv.authenticate(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached = true }))
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/", nil)
	ctx := context.WithValue(req.Context(), oapi.BearerAuthScopes, []string{})
	req = req.WithContext(ctx)
	req.Header.Set("Authorization", "Bearer "+secret)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	wantProblem(t, rec, http.StatusForbidden)
	if reached {
		t.Fatal("le handler ne doit pas être atteint")
	}
}
