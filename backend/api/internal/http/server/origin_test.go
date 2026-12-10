package server

import (
	"net/http"
	"strings"
	"testing"
)

const (
	plainOrigin = "http://192.0.2.10:3000"
	originLogin = `{"email":"` + testEmail + `","password":"` + testPhrase + `"}`
)

func TestPlainHTTPOriginUsesPlainCookie(t *testing.T) {
	e := newEnvOrigin(t, plainOrigin)
	rec := e.do(http.MethodPost, "/api/v1/auth/login", originLogin,
		withHeader("Origin", plainOrigin), withHeader("Host", "api:8080"))
	if rec.Code != http.StatusOK {
		t.Fatalf("login: %d %s", rec.Code, rec.Body)
	}
	var value string
	for _, c := range rec.Result().Cookies() {
		if c.Name == sessionCookie {
			t.Fatal("cookie __Host- inattendu")
		}
		if c.Name == sessionCookiePlain {
			if c.Secure || !c.HttpOnly || c.Path != "/" || c.SameSite != http.SameSiteStrictMode {
				t.Fatalf("attributs du cookie: %+v", c)
			}
			value = c.Value
		}
	}
	if value == "" {
		t.Fatal("cookie wt_session absent")
	}
	me := e.do(http.MethodGet, "/api/v1/auth/me", "", func(r *http.Request) { r.Header.Add("Cookie", sessionCookiePlain+"="+value) })
	if me.Code != http.StatusOK {
		t.Fatalf("me: %d %s", me.Code, me.Body)
	}
}

func TestTrustedOriginBypassesCSRF(t *testing.T) {
	e := newEnvOrigin(t, plainOrigin)
	rec := e.do(http.MethodPost, "/api/v1/auth/login", originLogin, withHeader("Origin", plainOrigin))
	if rec.Code != http.StatusOK {
		t.Fatalf("origine de confiance: %d %s", rec.Code, rec.Body)
	}
	rec = e.do(http.MethodPost, "/api/v1/auth/login", originLogin, withHeader("Origin", "http://192.0.2.99:3000"))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("autre origine: %d", rec.Code)
	}
}

func TestSecureCookieNames(t *testing.T) {
	for _, o := range []string{"https://app.example.test", "http://localhost:3000", "http://127.0.0.1:3000"} {
		e := newEnvOrigin(t, o)
		if e.srv.cookieName != sessionCookie {
			t.Fatalf("%s: %s", o, e.srv.cookieName)
		}
	}
}

func TestInvalidOriginFailsStartup(t *testing.T) {
	for _, o := range []string{"192.0.2.10:3000", "ftp://192.0.2.10", "http://", "http://0.0.0.0:3000", "http://[::]:3000"} {
		if _, _, err := build(nil, o); err == nil || !strings.Contains(err.Error(), "APP_ORIGIN") {
			t.Fatalf("%q: %v", o, err)
		}
	}
}

func TestHTTPSIgnoresPlainCookie(t *testing.T) {
	const origin = "https://app.example.test"
	e := newEnvOrigin(t, origin)
	rec := e.do(http.MethodPost, "/api/v1/auth/login", originLogin, withHeader("Origin", origin))
	if rec.Code != http.StatusOK {
		t.Fatalf("login: %d %s", rec.Code, rec.Body)
	}
	var value string
	for _, c := range rec.Result().Cookies() {
		if c.Name == sessionCookie {
			value = c.Value
		}
	}
	if value == "" {
		t.Fatal("cookie __Host- absent")
	}
	me := e.do(http.MethodGet, "/api/v1/auth/me", "", func(r *http.Request) { r.Header.Add("Cookie", sessionCookiePlain+"="+value) })
	if me.Code != http.StatusUnauthorized {
		t.Fatalf("me: %d %s", me.Code, me.Body)
	}
}

func TestPlainHTTPLogoutClearsPlainCookie(t *testing.T) {
	e := newEnvOrigin(t, plainOrigin)
	rec := e.do(http.MethodPost, "/api/v1/auth/logout", "", withHeader("Origin", plainOrigin))
	for _, c := range rec.Result().Cookies() {
		if c.Name == sessionCookiePlain && c.MaxAge < 0 {
			return
		}
	}
	t.Fatalf("wt_session non expiré: %v", rec.Result().Cookies())
}
