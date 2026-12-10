package server

import (
	"context"
	"errors"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func toRunRequest(r store.AgentRunRequest) oapi.RunRequest {
	return oapi.RunRequest{Id: r.ID, RequestedAt: r.RequestedAt, ClaimedAt: r.ClaimedAt}
}

func (s *Server) CreateRunRequest(ctx context.Context, _ oapi.CreateRunRequestRequestObject) (oapi.CreateRunRequestResponseObject, error) {
	r, created, err := s.store.RequestAgentRun(ctx)
	if err != nil {
		return nil, fail(err, "Demande", "création de la demande")
	}
	if created {
		return oapi.CreateRunRequest201JSONResponse(toRunRequest(r)), nil
	}
	return oapi.CreateRunRequest200JSONResponse(toRunRequest(r)), nil
}

func (s *Server) GetLatestRunRequest(ctx context.Context, _ oapi.GetLatestRunRequestRequestObject) (oapi.GetLatestRunRequestResponseObject, error) {
	r, err := s.store.GetLatestAgentRunRequest(ctx)
	if err != nil {
		return nil, fail(err, "Demande", "lecture de la demande")
	}
	return oapi.GetLatestRunRequest200JSONResponse(toRunRequest(r)), nil
}

func (s *Server) ClaimRunRequest(ctx context.Context, _ oapi.ClaimRunRequestRequestObject) (oapi.ClaimRunRequestResponseObject, error) {
	r, err := s.store.ClaimAgentRunRequest(ctx)
	if errors.Is(err, store.ErrNotFound) {
		return oapi.ClaimRunRequest200JSONResponse(oapi.RunRequestClaim{Claimed: false}), nil
	}
	if err != nil {
		return nil, fail(err, "Demande", "prise en charge de la demande")
	}
	return oapi.ClaimRunRequest200JSONResponse(oapi.RunRequestClaim{Claimed: true, Id: &r.ID}), nil
}
