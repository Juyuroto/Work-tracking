package server

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"strings"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func (s *Server) authenticate(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, cookieKey := r.Context().Value(oapi.CookieAuthScopes).([]string)
		bearerScopes, bearerKey := r.Context().Value(oapi.BearerAuthScopes).([]string)
		if !cookieKey && !bearerKey {
			next.ServeHTTP(w, r)
			return
		}
		p, err := s.principal(r.Context(), r, bearerKey && len(bearerScopes) > 0, bearerScopes)
		if err != nil {
			var pe *problem.Error
			if errors.As(err, &pe) {
				slog.WarnContext(r.Context(), "accès refusé",
					"method", r.Method, "path", r.URL.Path, "status", pe.Status, "token_id", p.TokenID)
			}
			if errors.Is(err, errUnauthorized) && r.Method == http.MethodPost && r.URL.Path == logoutPath {
				next.ServeHTTP(w, r)
				return
			}
			problem.Handle(w, r, err)
			return
		}
		next.ServeHTTP(w, r.WithContext(auth.WithPrincipal(r.Context(), p)))
	})
}

func (s *Server) principal(ctx context.Context, r *http.Request, bearerAllowed bool, scopes []string) (auth.Principal, error) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		hash := auth.HashToken(c.Value)
		sess, err := s.store.GetSessionByHash(ctx, hash)
		if err == nil {
			if err := s.store.TouchSession(ctx, sess.ID); err != nil {
				return auth.Principal{}, fmt.Errorf("mise à jour de la session: %w", err)
			}
			return auth.Principal{UserID: sess.UserID, Email: sess.Email, SessionHash: hash}, nil
		}
		if !errors.Is(err, store.ErrNotFound) {
			return auth.Principal{}, fmt.Errorf("lecture session: %w", err)
		}
	}
	secret, ok := bearerSecret(r)
	if !ok {
		return auth.Principal{}, errUnauthorized
	}
	tok, err := s.store.GetAPITokenByHash(ctx, auth.HashToken(secret))
	if errors.Is(err, store.ErrNotFound) {
		return auth.Principal{}, errUnauthorized
	}
	if err != nil {
		return auth.Principal{}, fmt.Errorf("lecture jeton: %w", err)
	}
	p := auth.Principal{TokenID: tok.ID, Scopes: tok.Scopes}
	if !bearerAllowed || !p.HasScopes(scopes) {
		return p, errForbidden
	}
	if err := s.store.TouchAPIToken(ctx, tok.ID); err != nil {
		return auth.Principal{}, fmt.Errorf("mise à jour du jeton: %w", err)
	}
	return p, nil
}

func bearerSecret(r *http.Request) (string, bool) {
	h := r.Header.Get("Authorization")
	const prefix = "bearer "
	if len(h) <= len(prefix) || !strings.EqualFold(h[:len(prefix)], prefix) {
		return "", false
	}
	return strings.TrimSpace(h[len(prefix):]), true
}

func (s *Server) rateLimitLogin(f oapi.StrictHandlerFunc, operationID string) oapi.StrictHandlerFunc {
	if operationID != "Login" {
		return f
	}
	return func(ctx context.Context, w http.ResponseWriter, r *http.Request, request any) (any, error) {
		ip := clientIP(r.RemoteAddr, r.Header.Values("X-Forwarded-For"))
		ok, wait := s.limiter.allow(ip)
		if !ok {
			slog.WarnContext(ctx, "connexion limitée", "ip", ip)
			return nil, &problem.Error{
				Status:     http.StatusTooManyRequests,
				Detail:     "Trop de tentatives, réessayez plus tard",
				RetryAfter: int(math.Ceil(wait.Seconds())),
			}
		}
		info := loginInfo{ip: ip}
		if c, err := r.Cookie(sessionCookie); err == nil {
			info.sessionHash = auth.HashToken(c.Value)
		}
		return f(context.WithValue(ctx, loginInfoKey{}, info), w, r, request)
	}
}

type loginInfo struct {
	ip          string
	sessionHash []byte
}

type loginInfoKey struct{}
