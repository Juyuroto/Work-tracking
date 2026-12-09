package server

import (
	"context"
	"net/http"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func toInteraction(i store.Interaction) oapi.Interaction {
	return oapi.Interaction{
		Id: i.ID, ApplicationId: i.ApplicationID, ContactId: i.ContactID,
		HappenedOn: openapi_types.Date{Time: i.HappenedOn}, Kind: oapi.InteractionKind(i.Kind), Summary: i.Summary,
		CreatedAt: i.CreatedAt, UpdatedAt: i.UpdatedAt,
	}
}

func (s *Server) ListInteractions(ctx context.Context, req oapi.ListInteractionsRequestObject) (oapi.ListInteractionsResponseObject, error) {
	limit, cur, err := pageParams(req.Params.Cursor, req.Params.Limit)
	if err != nil {
		return nil, err
	}
	rows, err := s.store.ListInteractions(ctx, store.ListInteractionsParams{
		Limit: fetchSize(limit), AfterID: cur.afterID(), ApplicationID: req.Params.ApplicationId, ContactID: req.Params.ContactId,
	})
	if err != nil {
		return nil, fail(err, "Interaction", "liste des interactions")
	}
	items, next := paginate(rows, limit, toInteraction, func(i store.Interaction) cursor { return cursor{ID: i.ID} })
	return oapi.ListInteractions200JSONResponse(oapi.InteractionPage{Items: items, NextCursor: next}), nil
}

func (s *Server) CreateInteraction(ctx context.Context, req oapi.CreateInteractionRequestObject) (oapi.CreateInteractionResponseObject, error) {
	b := req.Body
	i, err := s.store.CreateInteraction(ctx, store.CreateInteractionParams{
		ApplicationID: b.ApplicationId, ContactID: b.ContactId, HappenedOn: b.HappenedOn.Time,
		Kind: store.InteractionKind(b.Kind), Summary: b.Summary,
	})
	if err != nil {
		return nil, fail(err, "Interaction", "création de l'interaction", "application_id", "contact_id")
	}
	return oapi.CreateInteraction201JSONResponse(toInteraction(i)), nil
}

func (s *Server) GetInteraction(ctx context.Context, req oapi.GetInteractionRequestObject) (oapi.GetInteractionResponseObject, error) {
	i, err := s.store.GetInteraction(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Interaction", "lecture de l'interaction")
	}
	return oapi.GetInteraction200JSONResponse(toInteraction(i)), nil
}

func (s *Server) UpdateInteraction(ctx context.Context, req oapi.UpdateInteractionRequestObject) (oapi.UpdateInteractionResponseObject, error) {
	b := req.Body
	i, err := s.store.UpdateInteraction(ctx, store.UpdateInteractionParams{
		ID: req.Id, ApplicationID: b.ApplicationId, ContactID: b.ContactId, HappenedOn: b.HappenedOn.Time,
		Kind: store.InteractionKind(b.Kind), Summary: b.Summary,
	})
	if err != nil {
		return nil, fail(err, "Interaction", "mise à jour de l'interaction", "application_id", "contact_id")
	}
	return oapi.UpdateInteraction200JSONResponse(toInteraction(i)), nil
}

func (s *Server) DeleteInteraction(ctx context.Context, req oapi.DeleteInteractionRequestObject) (oapi.DeleteInteractionResponseObject, error) {
	n, err := s.store.DeleteInteraction(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Interaction", "suppression de l'interaction")
	}
	if n == 0 {
		return nil, problem.New(http.StatusNotFound, "Interaction introuvable")
	}
	return oapi.DeleteInteraction204Response{}, nil
}
