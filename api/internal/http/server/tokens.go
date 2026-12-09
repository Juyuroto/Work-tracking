package server

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"unicode/utf8"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const maxTokenName = 100

func toToken(t store.ApiToken) oapi.Token {
	scopes := make([]oapi.Scope, len(t.Scopes))
	for i, s := range t.Scopes {
		scopes[i] = oapi.Scope(s)
	}
	return oapi.Token{
		Id:         t.ID,
		Name:       t.Name,
		Scopes:     scopes,
		CreatedAt:  t.CreatedAt,
		LastUsedAt: t.LastUsedAt,
		RevokedAt:  t.RevokedAt,
	}
}

func (s *Server) ListTokens(ctx context.Context, req oapi.ListTokensRequestObject) (oapi.ListTokensResponseObject, error) {
	limit, cur, err := pageParams(req.Params.Cursor, req.Params.Limit)
	if err != nil {
		return nil, err
	}
	rows, err := s.store.ListAPITokens(ctx, store.ListAPITokensParams{Limit: fetchSize(limit), AfterID: cur.afterID()})
	if err != nil {
		return nil, fmt.Errorf("liste des jetons: %w", err)
	}
	items, next := paginate(rows, limit, toToken, func(t store.ApiToken) cursor { return cursor{ID: t.ID} })
	return oapi.ListTokens200JSONResponse(oapi.TokenPage{Items: items, NextCursor: next}), nil
}

func (s *Server) CreateToken(ctx context.Context, req oapi.CreateTokenRequestObject) (oapi.CreateTokenResponseObject, error) {
	var fields []problem.Field
	name := req.Body.Name
	if n := utf8.RuneCountInString(name); n < 1 || n > maxTokenName {
		fields = append(fields, problem.Field{Field: "name", Message: "1 à 100 caractères"})
	}
	scopes := make([]string, 0, len(req.Body.Scopes))
	for _, sc := range req.Body.Scopes {
		if !sc.Valid() {
			fields = append(fields, problem.Field{Field: "scopes", Message: "scope inconnu"})
			break
		}
		scopes = append(scopes, string(sc))
	}
	if len(scopes) == 0 && len(fields) == 0 {
		fields = append(fields, problem.Field{Field: "scopes", Message: "au moins un scope"})
	}
	if len(fields) > 0 {
		return nil, problem.Unprocessable(fields...)
	}
	slices.Sort(scopes)
	scopes = slices.Compact(scopes)

	secret, hash := auth.NewAPIToken()
	tok, err := s.store.CreateAPIToken(ctx, store.CreateAPITokenParams{Name: name, TokenHash: hash, Scopes: scopes})
	if err != nil {
		return nil, fmt.Errorf("création du jeton: %w", err)
	}
	slog.InfoContext(ctx, "jeton créé", "token_id", tok.ID, "name", tok.Name, "scopes", tok.Scopes)
	return oapi.CreateToken201JSONResponse{Token: toToken(tok), Secret: secret}, nil
}

func (s *Server) RevokeToken(ctx context.Context, req oapi.RevokeTokenRequestObject) (oapi.RevokeTokenResponseObject, error) {
	if _, err := s.store.RevokeAPIToken(ctx, req.Id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			return nil, problem.New(http.StatusNotFound, "Jeton introuvable")
		}
		return nil, fmt.Errorf("révocation du jeton: %w", err)
	}
	slog.InfoContext(ctx, "jeton révoqué", "token_id", req.Id)
	return oapi.RevokeToken204Response{}, nil
}
