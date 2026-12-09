package server

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const (
	maxBodyBytes     = 1 << 20
	loginMaxAttempts = 5
	loginWindow      = time.Minute
	dummyPhrase      = "mot-de-passe-factice"

	maxConcurrentVerify = 2
	readyTimeout        = 2 * time.Second
)

var (
	errUnauthorized       = problem.New(http.StatusUnauthorized, "Authentification requise")
	errForbidden          = problem.New(http.StatusForbidden, "Accès refusé")
	errInvalidCredentials = problem.New(http.StatusUnauthorized, "Identifiants invalides")
	errBusy               = &problem.Error{Status: http.StatusTooManyRequests, Detail: "Serveur occupé, réessayez", RetryAfter: 1}
)

type Server struct {
	store       *store.Store
	limiter     *limiter
	dummyHash   string
	verifySlots chan struct{}
	metrics     *metrics
	paris       *time.Location
	now         func() time.Time
}

func New(st *store.Store) (http.Handler, error) {
	_, h, err := build(st)
	return h, err
}

func build(st *store.Store) (*Server, http.Handler, error) {
	dummy, err := auth.HashPassword(dummyPhrase)
	if err != nil {
		return nil, nil, fmt.Errorf("hash factice: %w", err)
	}
	doc, err := oapi.GetSpec()
	if err != nil {
		return nil, nil, fmt.Errorf("contrat embarqué: %w", err)
	}
	validate, err := newValidator(doc)
	if err != nil {
		return nil, nil, fmt.Errorf("validateur: %w", err)
	}
	m, err := newMetrics(doc)
	if err != nil {
		return nil, nil, fmt.Errorf("métriques: %w", err)
	}
	paris, err := time.LoadLocation("Europe/Paris")
	if err != nil {
		return nil, nil, fmt.Errorf("fuseau Europe/Paris: %w", err)
	}
	s := &Server{
		store:       st,
		limiter:     newLimiter(loginMaxAttempts, loginWindow),
		dummyHash:   dummy,
		verifySlots: make(chan struct{}, maxConcurrentVerify),
		metrics:     m,
		paris:       paris,
		now:         time.Now,
	}

	r := chi.NewRouter()
	r.Use(m.observe)
	r.Get("/readyz", s.readyz)
	r.Method(http.MethodGet, "/metrics", m.handler())
	r.NotFound(func(w http.ResponseWriter, req *http.Request) {
		problem.Write(w, req, problem.New(http.StatusNotFound, "Ressource introuvable"))
	})
	r.MethodNotAllowed(func(w http.ResponseWriter, req *http.Request) {
		problem.Write(w, req, problem.New(http.StatusMethodNotAllowed, "Méthode non autorisée"))
	})
	strict := oapi.NewStrictHandlerWithOptions(s, []oapi.StrictMiddlewareFunc{s.rateLimitLogin}, oapi.StrictHTTPServerOptions{
		RequestErrorHandlerFunc:  problem.BadRequest,
		ResponseErrorHandlerFunc: problem.Handle,
	})
	oapi.HandlerWithOptions(strict, oapi.ChiServerOptions{
		BaseRouter:       r,
		Middlewares:      []oapi.MiddlewareFunc{validate, s.authenticate},
		ErrorHandlerFunc: problem.BadRequest,
	})

	csrf := http.NewCrossOriginProtection()
	csrf.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		problem.Write(w, req, problem.New(http.StatusForbidden, "Requête cross-origin refusée"))
	}))
	return s, csrf.Handler(http.MaxBytesHandler(r, maxBodyBytes)), nil
}

func (s *Server) today() time.Time {
	n := s.now().In(s.paris)
	return time.Date(n.Year(), n.Month(), n.Day(), 0, 0, 0, 0, time.UTC)
}

func (s *Server) readyz(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), readyTimeout)
	defer cancel()
	if err := s.store.Ping(ctx); err != nil {
		slog.ErrorContext(ctx, "base injoignable", "error", err)
		problem.Write(w, r, problem.New(http.StatusServiceUnavailable, "Base de données injoignable"))
		return
	}
	w.WriteHeader(http.StatusOK)
}
