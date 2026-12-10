package server

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const (
	sessionCookie      = "__Host-wt_session"
	sessionCookiePlain = "wt_session"
	logoutPath         = "/api/v1/auth/logout"
	sessionTTL         = 30 * 24 * time.Hour
)

func (s *Server) newSessionCookie(value string, ttl time.Duration) *http.Cookie {
	return &http.Cookie{ //nolint:gosec // Secure retiré volontairement en HTTP sur IP privée (APP_ORIGIN)
		Name:     s.cookieName,
		Value:    value,
		Path:     "/",
		MaxAge:   int(ttl.Seconds()),
		HttpOnly: true,
		Secure:   s.cookieName == sessionCookie,
		SameSite: http.SameSiteStrictMode,
	}
}

type logoutResponse struct{ cookie *http.Cookie }

func (l logoutResponse) VisitLogoutResponse(w http.ResponseWriter) error {
	http.SetCookie(w, l.cookie)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (s *Server) Login(ctx context.Context, req oapi.LoginRequestObject) (oapi.LoginResponseObject, error) {
	info, _ := ctx.Value(loginInfoKey{}).(loginInfo)
	user, err := s.store.GetUserByEmail(ctx, string(req.Body.Email))
	found := err == nil
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		return nil, fmt.Errorf("lecture utilisateur: %w", err)
	}
	hash := s.dummyHash
	if found {
		hash = user.PasswordHash
	}
	ok, err := s.verifyPassword(hash, req.Body.Password)
	if errors.Is(err, errBusy) {
		slog.WarnContext(ctx, "connexion différée, vérifications saturées", "ip", info.ip)
		return nil, err
	}
	if err != nil {
		return nil, fmt.Errorf("vérification du mot de passe: %w", err)
	}
	if !found || !ok {
		slog.WarnContext(ctx, "connexion refusée", "ip", info.ip, "reason", "identifiants invalides")
		return nil, errInvalidCredentials
	}

	secret, tokenHash := auth.NewSessionToken()
	if _, err := s.store.CreateSession(ctx, store.CreateSessionParams{
		UserID:    user.ID,
		TokenHash: tokenHash,
		ExpiresAt: time.Now().Add(sessionTTL),
	}); err != nil {
		return nil, fmt.Errorf("création de session: %w", err)
	}
	if _, err := s.store.DeleteExpiredSessions(ctx); err != nil {
		slog.WarnContext(ctx, "purge des sessions expirées", "error", err)
	}
	if info.sessionHash != nil {
		if err := s.store.DeleteSessionByHash(ctx, info.sessionHash); err != nil {
			return nil, fmt.Errorf("suppression de l'ancienne session: %w", err)
		}
	}
	slog.InfoContext(ctx, "connexion réussie", "user_id", user.ID, "ip", info.ip)
	cookie := s.newSessionCookie(secret, sessionTTL).String()
	return oapi.Login200JSONResponse{
		Body:    oapi.User{Id: user.ID, Email: openapi_types.Email(user.Email)},
		Headers: oapi.Login200ResponseHeaders{SetCookie: &cookie},
	}, nil
}

func (s *Server) Logout(ctx context.Context, _ oapi.LogoutRequestObject) (oapi.LogoutResponseObject, error) {
	if p, ok := auth.FromContext(ctx); ok && p.IsSession() {
		if err := s.store.DeleteSessionByHash(ctx, p.SessionHash); err != nil {
			return nil, fmt.Errorf("suppression de session: %w", err)
		}
	}
	return logoutResponse{cookie: s.newSessionCookie("", -time.Second)}, nil
}

func (s *Server) verifyPassword(hash, password string) (bool, error) {
	select {
	case s.verifySlots <- struct{}{}:
		defer func() { <-s.verifySlots }()
	default:
		return false, errBusy
	}
	return auth.VerifyPassword(hash, password)
}

func (s *Server) GetMe(ctx context.Context, _ oapi.GetMeRequestObject) (oapi.GetMeResponseObject, error) {
	p, _ := auth.FromContext(ctx)
	return oapi.GetMe200JSONResponse{Id: p.UserID, Email: openapi_types.Email(p.Email)}, nil
}
