package apitest

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/http/server"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
	"github.com/Juyuroto/Work-tracking/api/internal/testdb"
)

const (
	email  = "alain@example.test"
	phrase = "mot-de-passe-de-test"
)

var (
	pool     *pgxpool.Pool
	passHash = sync.OnceValues(func() (string, error) { return auth.HashPassword(phrase) })
)

func Main(m *testing.M) int { return testdb.Run(m, &pool) }

type Env struct {
	URL    string
	t      *testing.T
	cookie *http.Cookie
}

func New(t *testing.T) *Env {
	t.Helper()
	st := testdb.Reset(t, pool)
	hash, err := passHash()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.CreateUser(context.Background(), store.CreateUserParams{Email: email, PasswordHash: hash}); err != nil {
		t.Fatal(err)
	}
	h, err := server.New(st, "")
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(h)
	t.Cleanup(srv.Close)
	e := &Env{URL: srv.URL, t: t}
	login, err := http.NewRequestWithContext(t.Context(), http.MethodPost, e.URL+"/api/v1/auth/login",
		strings.NewReader(`{"email":"`+email+`","password":"`+phrase+`"}`))
	if err != nil {
		t.Fatal(err)
	}
	login.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(login)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK || len(resp.Cookies()) == 0 {
		t.Fatalf("login: %d", resp.StatusCode)
	}
	e.cookie = resp.Cookies()[0]
	return e
}

func (e *Env) Token(scopes ...string) string {
	e.t.Helper()
	body, err := json.Marshal(map[string]any{"name": "agent", "scopes": scopes})
	if err != nil {
		e.t.Fatal(err)
	}
	req, err := http.NewRequestWithContext(e.t.Context(), http.MethodPost, e.URL+"/api/v1/tokens", strings.NewReader(string(body)))
	if err != nil {
		e.t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(e.cookie)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		e.t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	var out struct {
		Secret string `json:"secret"`
	}
	if resp.StatusCode != http.StatusCreated || json.NewDecoder(resp.Body).Decode(&out) != nil || out.Secret == "" {
		e.t.Fatalf("création du jeton: %d", resp.StatusCode)
	}
	return out.Secret
}
