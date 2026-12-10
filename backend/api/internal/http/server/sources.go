package server

import (
	"context"
	"net/http"
	"regexp"
	"strings"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const maxSlugLen = 40

var (
	slugAccents = strings.NewReplacer(
		"à", "a", "â", "a", "ä", "a", "é", "e", "è", "e", "ê", "e", "ë", "e", "î", "i", "ï", "i",
		"ô", "o", "ö", "o", "ù", "u", "û", "u", "ü", "u", "ç", "c", "ÿ", "y", "ñ", "n", "œ", "oe", "æ", "ae",
	)
	slugInvalid = regexp.MustCompile(`[^a-z0-9]+`)
)

func deriveSlug(name string) string {
	s := strings.Trim(slugInvalid.ReplaceAllString(slugAccents.Replace(strings.ToLower(name)), "_"), "_")
	if len(s) > maxSlugLen {
		s = strings.TrimRight(s[:maxSlugLen], "_")
	}
	return s
}

func toSource(r store.Source) oapi.Source {
	return oapi.Source{
		Id: r.ID, Slug: r.Slug, Name: r.Name, Url: r.Url, Enabled: r.Enabled, Notes: r.Notes, Position: int(r.Position),
		CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}
}

func blankToNil(p *string) *string {
	if p == nil || *p == "" {
		return nil
	}
	return p
}

func (s *Server) ListSources(ctx context.Context, req oapi.ListSourcesRequestObject) (oapi.ListSourcesResponseObject, error) {
	rows, err := s.store.ListSources(ctx, req.Params.Enabled)
	if err != nil {
		return nil, fail(err, "Source", "liste des sources")
	}
	items := make([]oapi.Source, len(rows))
	for i, r := range rows {
		items[i] = toSource(r)
	}
	return oapi.ListSources200JSONResponse(oapi.SourceList{Items: items}), nil
}

func (s *Server) CreateSource(ctx context.Context, req oapi.CreateSourceRequestObject) (oapi.CreateSourceResponseObject, error) {
	b := req.Body
	name := strings.TrimSpace(b.Name)
	var nameCheck *problem.Field
	if name == "" {
		nameCheck = &problem.Field{Field: "name", Message: "nom obligatoire"}
	}
	slug := deriveSlug(name)
	if b.Slug != nil {
		slug = *b.Slug
	}
	var slugCheck *problem.Field
	if len(slug) < 2 {
		slugCheck = &problem.Field{Field: "slug", Message: "slug impossible à dériver du nom, à fournir"}
	}
	if err := invalid(nameCheck, slugCheck, urlField("url", b.Url)); err != nil {
		return nil, err
	}
	r, err := s.store.CreateSource(ctx, store.CreateSourceParams{
		Slug: slug, Name: name, Url: blankToNil(b.Url), Notes: blankToNil(b.Notes), Enabled: b.Enabled,
	})
	if err != nil {
		return nil, fail(err, "Source", "création de la source")
	}
	return oapi.CreateSource201JSONResponse(toSource(r)), nil
}

func (s *Server) UpdateSource(ctx context.Context, req oapi.UpdateSourceRequestObject) (oapi.UpdateSourceResponseObject, error) {
	b := req.Body
	var name *string
	var nameCheck *problem.Field
	if b.Name != nil {
		n := strings.TrimSpace(*b.Name)
		name = &n
		if n == "" {
			nameCheck = &problem.Field{Field: "name", Message: "nom obligatoire"}
		}
	}
	if err := invalid(nameCheck, urlField("url", b.Url)); err != nil {
		return nil, err
	}
	r, err := s.store.UpdateSource(ctx, store.UpdateSourceParams{
		ID: req.Id, Name: name, Url: b.Url, Notes: b.Notes, Enabled: b.Enabled, Position: toInt32(b.Position),
	})
	if err != nil {
		return nil, fail(err, "Source", "mise à jour de la source")
	}
	return oapi.UpdateSource200JSONResponse(toSource(r)), nil
}

func (s *Server) DeleteSource(ctx context.Context, req oapi.DeleteSourceRequestObject) (oapi.DeleteSourceResponseObject, error) {
	n, err := s.store.DeleteSource(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Source", "suppression de la source")
	}
	if n == 0 {
		return nil, problem.New(http.StatusNotFound, "Source introuvable")
	}
	return oapi.DeleteSource204Response{}, nil
}
