package server

import (
	"context"
	"net/http"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func toCompany(c store.Company) oapi.Company {
	return oapi.Company{
		Id: c.ID, Name: c.Name, Sector: c.Sector, City: c.City, Website: c.Website, Size: c.Size, Notes: c.Notes,
		CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt,
	}
}

func (s *Server) ListCompanies(ctx context.Context, req oapi.ListCompaniesRequestObject) (oapi.ListCompaniesResponseObject, error) {
	limit, cur, err := pageParams(req.Params.Cursor, req.Params.Limit)
	if err != nil {
		return nil, err
	}
	rows, err := s.store.ListCompanies(ctx, store.ListCompaniesParams{Limit: fetchSize(limit), AfterID: cur.afterID(), Q: req.Params.Q})
	if err != nil {
		return nil, fail(err, "Entreprise", "liste des entreprises")
	}
	items, next := paginate(rows, limit, toCompany, func(c store.Company) cursor { return cursor{ID: c.ID} })
	return oapi.ListCompanies200JSONResponse(oapi.CompanyPage{Items: items, NextCursor: next}), nil
}

func (s *Server) CreateCompany(ctx context.Context, req oapi.CreateCompanyRequestObject) (oapi.CreateCompanyResponseObject, error) {
	b := req.Body
	if err := invalid(urlField("website", b.Website)); err != nil {
		return nil, err
	}
	c, err := s.store.CreateCompany(ctx, store.CreateCompanyParams{
		Name: b.Name, Sector: b.Sector, City: b.City, Website: b.Website, Size: b.Size, Notes: b.Notes,
	})
	if err != nil {
		return nil, fail(err, "Entreprise", "création de l'entreprise")
	}
	return oapi.CreateCompany201JSONResponse(toCompany(c)), nil
}

func (s *Server) GetCompany(ctx context.Context, req oapi.GetCompanyRequestObject) (oapi.GetCompanyResponseObject, error) {
	c, err := s.store.GetCompany(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Entreprise", "lecture de l'entreprise")
	}
	return oapi.GetCompany200JSONResponse(toCompany(c)), nil
}

func (s *Server) UpdateCompany(ctx context.Context, req oapi.UpdateCompanyRequestObject) (oapi.UpdateCompanyResponseObject, error) {
	b := req.Body
	if err := invalid(urlField("website", b.Website)); err != nil {
		return nil, err
	}
	c, err := s.store.UpdateCompany(ctx, store.UpdateCompanyParams{
		ID: req.Id, Name: b.Name, Sector: b.Sector, City: b.City, Website: b.Website, Size: b.Size, Notes: b.Notes,
	})
	if err != nil {
		return nil, fail(err, "Entreprise", "mise à jour de l'entreprise")
	}
	return oapi.UpdateCompany200JSONResponse(toCompany(c)), nil
}

func (s *Server) DeleteCompany(ctx context.Context, req oapi.DeleteCompanyRequestObject) (oapi.DeleteCompanyResponseObject, error) {
	n, err := s.store.DeleteCompany(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Entreprise", "suppression de l'entreprise")
	}
	if n == 0 {
		return nil, problem.New(http.StatusNotFound, "Entreprise introuvable")
	}
	return oapi.DeleteCompany204Response{}, nil
}
