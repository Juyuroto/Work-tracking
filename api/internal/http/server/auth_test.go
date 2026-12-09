package server

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
)

const loginBody = `{"email":"` + testEmail + `","password":"` + testPhrase + `"}`

func TestLoginSetsSessionCookie(t *testing.T) {
	e := newEnv(t)
	rec := e.do(http.MethodPost, "/api/v1/auth/login", loginBody)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body)
	}
	if !strings.Contains(rec.Body.String(), testEmail) || strings.Contains(rec.Body.String(), "password") {
		t.Fatalf("corps inattendu: %s", rec.Body)
	}
	cookies := rec.Result().Cookies()
	if len(cookies) != 1 {
		t.Fatalf("%d cookies, want 1", len(cookies))
	}
	c := cookies[0]
	if c.Name != "__Host-wt_session" || !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteStrictMode ||
		c.Path != "/" || c.MaxAge != int((30*24*time.Hour).Seconds()) {
		t.Fatalf("attributs du cookie: %+v", c)
	}
	if len(c.Value) != 43 {
		t.Fatalf("valeur du cookie: %d caractères, want 43 (32 octets base64url)", len(c.Value))
	}
	if _, err := e.store.GetSessionByHash(t.Context(), auth.HashToken(c.Value)); err != nil {
		t.Fatalf("session introuvable par SHA-256: %v", err)
	}
	if _, err := e.store.GetSessionByHash(t.Context(), []byte(c.Value)); err == nil {
		t.Fatal("la valeur brute ne doit pas être la clé en base")
	}
}

func TestLoginFailuresAreIndistinguishable(t *testing.T) {
	e := newEnv(t)
	bad := e.do(http.MethodPost, "/api/v1/auth/login", `{"email":"`+testEmail+`","password":"mauvais-mot-de-passe"}`)
	unknown := e.do(http.MethodPost, "/api/v1/auth/login", `{"email":"inconnu@example.test","password":"mauvais-mot-de-passe"}`)
	wantProblem(t, bad, http.StatusUnauthorized)
	wantProblem(t, unknown, http.StatusUnauthorized)
	if bad.Body.String() != unknown.Body.String() {
		t.Fatalf("réponses différentes:\n%s\n%s", bad.Body, unknown.Body)
	}
	if bad.Header().Get("Set-Cookie") != "" {
		t.Fatal("cookie posé sur un échec")
	}
}

func TestLoginMalformedBody(t *testing.T) {
	e := newEnv(t)
	wantProblem(t, e.do(http.MethodPost, "/api/v1/auth/login", `{"email":`), http.StatusBadRequest)
}

func TestMe(t *testing.T) {
	e := newEnv(t)
	wantProblem(t, e.do(http.MethodGet, "/api/v1/auth/me", ""), http.StatusUnauthorized)
	wantProblem(t, e.do(http.MethodGet, "/api/v1/auth/me", "", withCookie("inconnu")), http.StatusUnauthorized)

	rec := e.do(http.MethodGet, "/api/v1/auth/me", "", withCookie(e.login()))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), testEmail) {
		t.Fatalf("me: %d %s", rec.Code, rec.Body)
	}
}

func TestLogout(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	rec := e.do(http.MethodPost, "/api/v1/auth/logout", "", withCookie(cookie))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("logout: %d %s", rec.Code, rec.Body)
	}
	cleared := rec.Result().Cookies()
	if len(cleared) != 1 || cleared[0].Name != "__Host-wt_session" || cleared[0].Value != "" || cleared[0].MaxAge >= 0 {
		t.Fatalf("cookie non effacé: %+v", cleared)
	}
	wantProblem(t, e.do(http.MethodGet, "/api/v1/auth/me", "", withCookie(cookie)), http.StatusUnauthorized)
}

func TestLogoutAlwaysClearsCookie(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	if _, err := testPool.Exec(t.Context(), `update sessions set expires_at = now() - interval '1 hour'`); err != nil {
		t.Fatal(err)
	}
	for name, opts := range map[string][]opt{
		"session expirée": {withCookie(cookie)},
		"sans cookie":     nil,
		"cookie inconnu":  {withCookie("inconnu")},
	} {
		t.Run(name, func(t *testing.T) {
			rec := e.do(http.MethodPost, "/api/v1/auth/logout", "", opts...)
			cleared := rec.Result().Cookies()
			if rec.Code != http.StatusNoContent || len(cleared) != 1 || cleared[0].MaxAge >= 0 {
				t.Fatalf("logout: %d %s %+v", rec.Code, rec.Body, cleared)
			}
		})
	}
}

func TestLoginReplacesPresentedSession(t *testing.T) {
	e := newEnv(t)
	old := e.login()
	rec := e.do(http.MethodPost, "/api/v1/auth/login", loginBody, withCookie(old))
	if rec.Code != http.StatusOK {
		t.Fatalf("login: %d %s", rec.Code, rec.Body)
	}
	if _, err := e.store.GetSessionByHash(t.Context(), auth.HashToken(old)); err == nil {
		t.Fatal("l'ancienne session doit être supprimée")
	}
	wantProblem(t, e.do(http.MethodGet, "/api/v1/auth/me", "", withCookie(old)), http.StatusUnauthorized)
}

func TestSessionInactivity(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	if _, err := testPool.Exec(t.Context(), `update sessions set last_seen_at = now() - interval '8 days'`); err != nil {
		t.Fatal(err)
	}
	wantProblem(t, e.do(http.MethodGet, "/api/v1/auth/me", "", withCookie(cookie)), http.StatusUnauthorized)
}

func TestSessionLastSeenIsTouched(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	if _, err := testPool.Exec(t.Context(), `update sessions set last_seen_at = now() - interval '3 days'`); err != nil {
		t.Fatal(err)
	}
	if rec := e.do(http.MethodGet, "/api/v1/auth/me", "", withCookie(cookie)); rec.Code != http.StatusOK {
		t.Fatalf("me: %d", rec.Code)
	}
	var fresh bool
	if err := testPool.QueryRow(t.Context(), `select last_seen_at > now() - interval '1 minute' from sessions`).Scan(&fresh); err != nil || !fresh {
		t.Fatalf("last_seen_at non mis à jour: fresh=%v err=%v", fresh, err)
	}
}

func TestLoginVerificationIsBounded(t *testing.T) {
	e := newEnv(t)
	for range maxConcurrentVerify {
		e.srv.verifySlots <- struct{}{}
	}
	rec := e.do(http.MethodPost, "/api/v1/auth/login", loginBody)
	wantProblem(t, rec, http.StatusTooManyRequests)
	if rec.Header().Get("Retry-After") != "1" {
		t.Fatalf("Retry-After = %q", rec.Header().Get("Retry-After"))
	}
	for range maxConcurrentVerify {
		<-e.srv.verifySlots
	}
	if rec := e.do(http.MethodPost, "/api/v1/auth/login", loginBody); rec.Code != http.StatusOK {
		t.Fatalf("login après libération: %d", rec.Code)
	}
}

func TestExpiredSession(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	if _, err := testPool.Exec(t.Context(), `update sessions set expires_at = now() - interval '1 hour'`); err != nil {
		t.Fatal(err)
	}
	wantProblem(t, e.do(http.MethodGet, "/api/v1/auth/me", "", withCookie(cookie)), http.StatusUnauthorized)
}

func TestLoginRateLimit(t *testing.T) {
	e := newEnv(t)
	bad := `{"email":"` + testEmail + `","password":"mauvais-mot-de-passe"}`
	for range loginMaxAttempts {
		wantProblem(t, e.do(http.MethodPost, "/api/v1/auth/login", bad), http.StatusUnauthorized)
	}
	rec := e.do(http.MethodPost, "/api/v1/auth/login", loginBody)
	wantProblem(t, rec, http.StatusTooManyRequests)
	if ra := rec.Header().Get("Retry-After"); ra == "" || ra == "0" {
		t.Fatalf("Retry-After = %q", ra)
	}
	other := e.do(http.MethodPost, "/api/v1/auth/login", bad, withHeader("X-Forwarded-For", "198.51.100.7"))
	wantProblem(t, other, http.StatusUnauthorized)
	spoofed := e.do(http.MethodPost, "/api/v1/auth/login", bad, withHeader("X-Forwarded-For", "198.51.100.8, 192.0.2.1"))
	wantProblem(t, spoofed, http.StatusTooManyRequests)
}

func TestCrossOriginIsRejected(t *testing.T) {
	e := newEnv(t)
	cookie := e.login()
	cross := e.do(http.MethodPost, "/api/v1/auth/logout", "", withCookie(cookie), withHeader("Origin", "https://evil.example"))
	wantProblem(t, cross, http.StatusForbidden)
	fetch := e.do(http.MethodPost, "/api/v1/auth/logout", "", withCookie(cookie), withHeader("Sec-Fetch-Site", "cross-site"))
	wantProblem(t, fetch, http.StatusForbidden)
	if _, err := e.store.GetSessionByHash(t.Context(), auth.HashToken(cookie)); err != nil {
		t.Fatalf("la session ne doit pas avoir été supprimée: %v", err)
	}
	same := e.do(http.MethodPost, "/api/v1/auth/logout", "", withCookie(cookie), withHeader("Origin", "http://example.com"))
	if same.Code != http.StatusNoContent {
		t.Fatalf("même origine: %d %s", same.Code, same.Body)
	}
}

func TestClientIP(t *testing.T) {
	cases := []struct {
		name   string
		remote string
		xff    []string
		want   string
	}{
		{"sans en-tête", "192.0.2.1:4000", nil, "192.0.2.1"},
		{"une valeur", "127.0.0.1:4000", []string{"203.0.113.9"}, "203.0.113.9"},
		{"dernière valeur", "127.0.0.1:4000", []string{"1.1.1.1, 203.0.113.9"}, "203.0.113.9"},
		{"plusieurs en-têtes", "127.0.0.1:4000", []string{"1.1.1.1", "203.0.113.9"}, "203.0.113.9"},
		{"valeur invalide", "127.0.0.1:4000", []string{"n'importe quoi"}, "127.0.0.1"},
		{"ipv6 groupée en /64", "127.0.0.1:4000", []string{"2001:db8:1:2:aaaa:bbbb:cccc:dddd"}, "2001:db8:1:2::"},
		{"ipv6 même /64", "127.0.0.1:4000", []string{"2001:db8:1:2::1"}, "2001:db8:1:2::"},
		{"ipv6 remote addr", "[2001:db8:1:2:1:2:3:4]:4000", nil, "2001:db8:1:2::"},
		{"ipv4 mappée en ipv6", "127.0.0.1:4000", []string{"::ffff:203.0.113.9"}, "203.0.113.9"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := clientIP(c.remote, c.xff); got != c.want {
				t.Fatalf("clientIP = %q, want %q", got, c.want)
			}
		})
	}
}

func TestLimiterWindow(t *testing.T) {
	now := time.Date(2026, 12, 9, 10, 0, 0, 0, time.UTC)
	l := newLimiter(2, time.Minute)
	l.now = func() time.Time { return now }
	for range 2 {
		if ok, _ := l.allow("a"); !ok {
			t.Fatal("refusé trop tôt")
		}
	}
	ok, wait := l.allow("a")
	if ok || wait != time.Minute {
		t.Fatalf("ok=%v wait=%v", ok, wait)
	}
	if ok, _ := l.allow("b"); !ok {
		t.Fatal("une autre clé ne doit pas être limitée")
	}
	now = now.Add(time.Minute)
	if ok, _ := l.allow("a"); !ok {
		t.Fatal("la fenêtre doit être réinitialisée")
	}
}
