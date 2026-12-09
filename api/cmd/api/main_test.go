package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealthz(t *testing.T) {
	rec := httptest.NewRecorder()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/healthz", nil)

	newRouter(http.NotFoundHandler()).ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusOK)
	}
}

func TestRouterForwardsOps(t *testing.T) {
	api := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusTeapot) })
	for _, path := range []string{"/readyz", "/metrics", "/api/v1/companies"} {
		rec := httptest.NewRecorder()
		newRouter(api).ServeHTTP(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, nil))
		if rec.Code != http.StatusTeapot {
			t.Fatalf("%s: status = %d", path, rec.Code)
		}
	}
	rec := httptest.NewRecorder()
	newRouter(api).ServeHTTP(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/autre", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("/autre: status = %d", rec.Code)
	}
}
