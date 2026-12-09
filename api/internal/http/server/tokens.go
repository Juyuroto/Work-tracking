package server

import (
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"unicode/utf8"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const (
	defaultLimit  = 50
	maxLimit      = 200
	maxTokenName  = 100
	cursorInvalid = "Curseur invalide"
)

func encodeCursor(id int64) string {
	return base64.RawURLEncoding.EncodeToString([]byte(strconv.FormatInt(id, 10)))
}

func decodeCursor(c string) (int64, error) {
	raw, err := base64.RawURLEncoding.DecodeString(c)
	if err != nil {
		return 0, problem.New(http.StatusBadRequest, cursorInvalid)
	}
	id, err := strconv.ParseInt(string(raw), 10, 64)
	if err != nil || id < 0 {
		return 0, problem.New(http.StatusBadRequest, cursorInvalid)
	}
	return id, nil
}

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
	limit := defaultLimit
	if req.Params.Limit != nil {
		limit = *req.Params.Limit
	}
	if limit < 1 || limit > maxLimit {
		return nil, problem.New(http.StatusBadRequest, "Limite invalide")
	}
	var after *int64
	if req.Params.Cursor != nil {
		id, err := decodeCursor(*req.Params.Cursor)
		if err != nil {
			return nil, err
		}
		after = &id
	}
	rows, err := s.store.ListAPITokens(ctx, store.ListAPITokensParams{Limit: int32(limit + 1), AfterID: after})
	if err != nil {
		return nil, fmt.Errorf("liste des jetons: %w", err)
	}
	page := oapi.TokenPage{Items: make([]oapi.Token, 0, len(rows))}
	if len(rows) > limit {
		rows = rows[:limit]
		next := encodeCursor(rows[limit-1].ID)
		page.NextCursor = &next
	}
	for _, t := range rows {
		page.Items = append(page.Items, toToken(t))
	}
	return oapi.ListTokens200JSONResponse(page), nil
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
