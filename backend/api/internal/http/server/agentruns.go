package server

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func toAgentRun(r store.AgentRun) oapi.AgentRun {
	out := oapi.AgentRun{
		Id: r.ID, Kind: oapi.AgentRunKind(r.Kind), StartedAt: r.StartedAt, FinishedAt: r.FinishedAt,
		Status: castPtr[oapi.AgentRunStatus](r.Status), OffersAdded: int(r.OffersAdded), Summary: r.Summary, Error: r.Error,
	}
	if len(r.Sources) > 0 {
		var m map[string]oapi.SourceStats
		if err := json.Unmarshal(r.Sources, &m); err != nil {
			slog.Error("sources du run illisibles", "run_id", r.ID, "error", err)
		} else if m != nil {
			out.Sources = &m
		}
	}
	return out
}

func (s *Server) ListAgentRuns(ctx context.Context, req oapi.ListAgentRunsRequestObject) (oapi.ListAgentRunsResponseObject, error) {
	limit, cur, err := pageParams(req.Params.Cursor, req.Params.Limit)
	if err != nil {
		return nil, err
	}
	rows, err := s.store.ListAgentRuns(ctx, store.ListAgentRunsParams{
		Limit: fetchSize(limit), BeforeID: cur.afterID(), Kind: castPtr[store.AgentRunKind](req.Params.Kind),
	})
	if err != nil {
		return nil, fail(err, "Run", "liste des runs")
	}
	items, next := paginate(rows, limit, toAgentRun, func(r store.AgentRun) cursor { return cursor{ID: r.ID} })
	return oapi.ListAgentRuns200JSONResponse(oapi.AgentRunPage{Items: items, NextCursor: next}), nil
}

func (s *Server) StartAgentRun(ctx context.Context, req oapi.StartAgentRunRequestObject) (oapi.StartAgentRunResponseObject, error) {
	r, err := s.store.CreateAgentRun(ctx, store.AgentRunKind(req.Body.Kind))
	if err != nil {
		return nil, fail(err, "Run", "création du run")
	}
	return oapi.StartAgentRun201JSONResponse(toAgentRun(r)), nil
}

func (s *Server) FinishAgentRun(ctx context.Context, req oapi.FinishAgentRunRequestObject) (oapi.FinishAgentRunResponseObject, error) {
	b := req.Body
	var sources []byte
	if b.Sources != nil {
		var err error
		if sources, err = json.Marshal(b.Sources); err != nil {
			return nil, fmt.Errorf("encodage des sources: %w", err)
		}
	}
	status := store.AgentRunStatus(b.Status)
	r, err := s.store.FinishAgentRun(ctx, store.MarkAgentRunFinishedParams{
		ID: req.Id, Status: &status, Sources: sources, Summary: b.Summary, Error: b.Error, OffersAdded: toInt32(b.OffersAdded),
	})
	if err != nil {
		return nil, fail(err, "Run", "fin du run")
	}
	return oapi.FinishAgentRun200JSONResponse(toAgentRun(r)), nil
}
