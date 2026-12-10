package server

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	_ "time/tzdata"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
	"github.com/Juyuroto/Work-tracking/api/internal/testdb"
)

const (
	testEmail  = "alain@example.test"
	testPhrase = "mot-de-passe-de-test"
)

var (
	testPool *pgxpool.Pool
	testHash string
)

func TestMain(m *testing.M) {
	h, err := auth.HashPassword(testPhrase)
	if err != nil {
		panic(err)
	}
	testHash = h
	os.Exit(testdb.Run(m, &testPool))
}

type env struct {
	t     *testing.T
	store *store.Store
	srv   *Server
	h     http.Handler
}

func newEnv(t *testing.T) *env {
	t.Helper()
	return newEnvOrigin(t, "")
}

func newEnvOrigin(t *testing.T, origin string) *env {
	t.Helper()
	st := testdb.Reset(t, testPool)
	if _, err := st.CreateUser(context.Background(), store.CreateUserParams{Email: testEmail, PasswordHash: testHash}); err != nil {
		t.Fatal(err)
	}
	srv, h, err := build(st, origin)
	if err != nil {
		t.Fatal(err)
	}
	return &env{t: t, store: st, srv: srv, h: h}
}

type opt func(*http.Request)

func withCookie(value string) opt {
	return func(r *http.Request) { r.Header.Add("Cookie", sessionCookie+"="+value) }
}

func withBearer(secret string) opt {
	return func(r *http.Request) { r.Header.Set("Authorization", "Bearer "+secret) }
}

func withHeader(k, v string) opt {
	return func(r *http.Request) { r.Header.Set(k, v) }
}

func (e *env) do(method, path, body string, opts ...opt) *httptest.ResponseRecorder {
	e.t.Helper()
	var rd io.Reader
	if body != "" {
		rd = strings.NewReader(body)
	}
	req := httptest.NewRequestWithContext(e.t.Context(), method, path, rd)
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	for _, o := range opts {
		o(req)
	}
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	return rec
}

func (e *env) login() string {
	e.t.Helper()
	rec := e.do(http.MethodPost, "/api/v1/auth/login", `{"email":"`+testEmail+`","password":"`+testPhrase+`"}`)
	if rec.Code != http.StatusOK {
		e.t.Fatalf("login: %d %s", rec.Code, rec.Body)
	}
	for _, c := range rec.Result().Cookies() {
		if c.Name == sessionCookie {
			return c.Value
		}
	}
	e.t.Fatal("login: cookie absent")
	return ""
}

func (e *env) createToken(cookie string, scopes ...string) (id int64, secret string) {
	e.t.Helper()
	b, _ := json.Marshal(map[string]any{"name": "agent", "scopes": scopes})
	rec := e.do(http.MethodPost, "/api/v1/tokens", string(b), withCookie(cookie))
	if rec.Code != http.StatusCreated {
		e.t.Fatalf("création jeton: %d %s", rec.Code, rec.Body)
	}
	var out struct {
		Token struct {
			ID int64 `json:"id"`
		} `json:"token"`
		Secret string `json:"secret"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		e.t.Fatal(err)
	}
	return out.Token.ID, out.Secret
}

func wantProblem(t *testing.T, rec *httptest.ResponseRecorder, status int) {
	t.Helper()
	if rec.Code != status {
		t.Fatalf("status = %d, want %d (%s)", rec.Code, status, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/problem+json" {
		t.Fatalf("Content-Type = %q", ct)
	}
	var p struct {
		Status int    `json:"status"`
		Title  string `json:"title"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &p); err != nil || p.Status != status || p.Title == "" {
		t.Fatalf("corps problem invalide: %s (%v)", rec.Body, err)
	}
}
