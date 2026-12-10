package server

import (
	"context"
	"net/http"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

var applicationFKFields = []string{"company_id", "offer_id"}

func toApplication(a store.Application) oapi.Application {
	return oapi.Application{
		Id: a.ID, CompanyId: a.CompanyID, OfferId: a.OfferID, Title: a.Title, Kind: oapi.ApplicationKind(a.Kind),
		Url: a.Url, Status: oapi.ApplicationStatus(a.Status), AppliedOn: toDate(a.AppliedOn), NextAction: a.NextAction,
		NextActionOn: toDate(a.NextActionOn), CvVersion: a.CvVersion, CoverLetter: a.CoverLetter, Notes: a.Notes,
		CreatedAt: a.CreatedAt, UpdatedAt: a.UpdatedAt,
	}
}

func (s *Server) ListApplications(ctx context.Context, req oapi.ListApplicationsRequestObject) (oapi.ListApplicationsResponseObject, error) {
	limit, cur, err := pageParams(req.Params.Cursor, req.Params.Limit)
	if err != nil {
		return nil, err
	}
	rows, err := s.store.ListApplications(ctx, store.ListApplicationsParams{
		Limit: fetchSize(limit), AfterID: cur.afterID(),
		Status: castPtr[store.ApplicationStatus](req.Params.Status), CompanyID: req.Params.CompanyId,
	})
	if err != nil {
		return nil, fail(err, "Candidature", "liste des candidatures")
	}
	items, next := paginate(rows, limit, toApplication, func(a store.Application) cursor { return cursor{ID: a.ID} })
	return oapi.ListApplications200JSONResponse(oapi.ApplicationPage{Items: items, NextCursor: next}), nil
}

func (s *Server) CreateApplication(ctx context.Context, req oapi.CreateApplicationRequestObject) (oapi.CreateApplicationResponseObject, error) {
	b := req.Body
	if err := invalid(urlField("url", b.Url)); err != nil {
		return nil, err
	}
	a, err := s.store.CreateApplication(ctx, store.CreateApplicationParams{
		CompanyID: b.CompanyId, OfferID: b.OfferId, Title: b.Title, Kind: store.ApplicationKind(b.Kind), Url: b.Url,
		AppliedOn: s.appliedOn(b.Status, b.AppliedOn), NextAction: b.NextAction, NextActionOn: toTime(b.NextActionOn),
		CvVersion: b.CvVersion, CoverLetter: b.CoverLetter, Notes: b.Notes,
		Status: castPtr[store.ApplicationStatus](b.Status),
	})
	if err != nil {
		return nil, fail(err, "Candidature", "création de la candidature", applicationFKFields...)
	}
	return oapi.CreateApplication201JSONResponse(toApplication(a)), nil
}

func (s *Server) appliedOn(status *oapi.ApplicationStatus, d *openapi_types.Date) *time.Time {
	t := toTime(d)
	if t == nil && status != nil && *status == oapi.ApplicationStatusEnvoyee {
		today := s.today()
		return &today
	}
	return t
}

func (s *Server) GetApplication(ctx context.Context, req oapi.GetApplicationRequestObject) (oapi.GetApplicationResponseObject, error) {
	a, err := s.store.GetApplication(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Candidature", "lecture de la candidature")
	}
	return oapi.GetApplication200JSONResponse(toApplication(a)), nil
}

func (s *Server) UpdateApplication(ctx context.Context, req oapi.UpdateApplicationRequestObject) (oapi.UpdateApplicationResponseObject, error) {
	b := req.Body
	if err := invalid(urlField("url", b.Url)); err != nil {
		return nil, err
	}
	a, err := s.store.UpdateApplication(ctx, store.UpdateApplicationParams{
		ID: req.Id, CompanyID: b.CompanyId, OfferID: b.OfferId, Title: b.Title, Kind: store.ApplicationKind(b.Kind), Url: b.Url,
		AppliedOn: s.appliedOn(b.Status, b.AppliedOn), NextAction: b.NextAction, NextActionOn: toTime(b.NextActionOn),
		CvVersion: b.CvVersion, CoverLetter: b.CoverLetter, Notes: b.Notes,
		Status: castPtr[store.ApplicationStatus](b.Status),
	})
	if err != nil {
		return nil, fail(err, "Candidature", "mise à jour de la candidature", applicationFKFields...)
	}
	return oapi.UpdateApplication200JSONResponse(toApplication(a)), nil
}

func (s *Server) UpdateApplicationStatus(ctx context.Context, req oapi.UpdateApplicationStatusRequestObject) (oapi.UpdateApplicationStatusResponseObject, error) {
	status := store.ApplicationStatus(req.Body.Status)
	cur, err := s.store.GetApplication(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Candidature", "lecture de la candidature")
	}
	var a store.Application
	if status == store.ApplicationStatusEnvoyee && cur.AppliedOn == nil {
		today := s.today()
		a, err = s.store.UpdateApplication(ctx, store.UpdateApplicationParams{
			ID: cur.ID, CompanyID: cur.CompanyID, OfferID: cur.OfferID, Title: cur.Title, Kind: cur.Kind, Url: cur.Url,
			AppliedOn: &today, NextAction: cur.NextAction, NextActionOn: cur.NextActionOn, CvVersion: cur.CvVersion,
			CoverLetter: cur.CoverLetter, Notes: cur.Notes, Status: &status,
		})
	} else {
		a, err = s.store.UpdateApplicationStatus(ctx, store.UpdateApplicationStatusParams{ID: cur.ID, Status: status})
	}
	if err != nil {
		return nil, fail(err, "Candidature", "changement de statut")
	}
	return oapi.UpdateApplicationStatus200JSONResponse(toApplication(a)), nil
}

func (s *Server) DeleteApplication(ctx context.Context, req oapi.DeleteApplicationRequestObject) (oapi.DeleteApplicationResponseObject, error) {
	n, err := s.store.DeleteApplication(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Candidature", "suppression de la candidature")
	}
	if n == 0 {
		return nil, problem.New(http.StatusNotFound, "Candidature introuvable")
	}
	return oapi.DeleteApplication204Response{}, nil
}
