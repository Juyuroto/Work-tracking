package server

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func toOffer(o store.Offer) oapi.Offer {
	tech := o.Tech
	if tech == nil {
		tech = []string{}
	}
	found := o.FoundAt
	return oapi.Offer{
		Id: o.ID, Url: o.Url, Fingerprint: o.Fingerprint, Title: o.Title, CompanyName: o.CompanyName, City: o.City,
		Remote: castPtr[oapi.OfferRemote](o.Remote), Kind: oapi.OfferKind(o.Kind), Source: o.Source,
		PublishedOn: toDate(o.PublishedOn), StartOn: toDate(o.StartOn), DurationMonths: toInt(o.DurationMonths),
		Description: o.Description, Tech: tech, Score: toInt(o.Score), ScoreReason: o.ScoreReason, Level: o.Level,
		Status: oapi.OfferStatus(o.Status), DiscardReason: o.DiscardReason, FoundAt: &found,
		CreatedAt: o.CreatedAt, UpdatedAt: o.UpdatedAt,
	}
}

func (s *Server) ListOffers(ctx context.Context, req oapi.ListOffersRequestObject) (oapi.ListOffersResponseObject, error) {
	limit, cur, err := pageParams(req.Params.Cursor, req.Params.Limit)
	if err != nil {
		return nil, err
	}
	status := castPtr[store.OfferStatus](req.Params.Status)
	kind := castPtr[store.OfferKind](req.Params.Kind)
	minScore := toInt32(req.Params.MinScore)

	var (
		rows []store.Offer
		key  func(store.Offer) cursor
	)
	if req.Params.Sort != nil && *req.Params.Sort == oapi.Recent {
		if cur != nil && cur.At == nil {
			return nil, problem.New(http.StatusBadRequest, cursorInvalid)
		}
		key = func(o store.Offer) cursor {
			at := o.UpdatedAt.UnixMicro()
			return cursor{ID: o.ID, At: &at}
		}
		rows, err = s.store.ListOffersRecent(ctx, store.ListOffersRecentParams{
			Limit: fetchSize(limit), Status: status, Kind: kind, MinScore: minScore, Q: req.Params.Q,
			AfterID: cur.afterID(), AfterUpdatedAt: cur.afterTime(),
		})
	} else {
		if cur != nil && cur.Score == nil {
			return nil, problem.New(http.StatusBadRequest, cursorInvalid)
		}
		key = func(o store.Offer) cursor {
			score := o.ScoreKey()
			return cursor{ID: o.ID, Score: &score}
		}
		rows, err = s.store.ListOffersByScore(ctx, store.ListOffersByScoreParams{
			Limit: fetchSize(limit), Status: status, Kind: kind, MinScore: minScore, Q: req.Params.Q,
			AfterID: cur.afterID(), AfterScore: cur.afterScore(),
		})
	}
	if err != nil {
		return nil, fail(err, "Offre", "liste des offres")
	}
	items, next := paginate(rows, limit, toOffer, key)
	return oapi.ListOffers200JSONResponse(oapi.OfferPage{Items: items, NextCursor: next}), nil
}

func (s *Server) UpsertOffer(ctx context.Context, req oapi.UpsertOfferRequestObject) (oapi.UpsertOfferResponseObject, error) {
	b := req.Body
	var tech []string
	if b.Tech != nil {
		tech = *b.Tech
	}
	o, created, err := s.store.UpsertOffer(ctx, store.InsertOfferParams{
		Url: b.Url, Title: b.Title, CompanyName: b.CompanyName, City: b.City,
		Remote: castPtr[store.OfferRemote](b.Remote), Kind: store.OfferKind(b.Kind), Source: b.Source,
		PublishedOn: toTime(b.PublishedOn), StartOn: toTime(b.StartOn), DurationMonths: toInt32(b.DurationMonths),
		Description: b.Description, Score: toInt32(b.Score), ScoreReason: b.ScoreReason, Level: b.Level, Tech: tech, FoundAt: b.FoundAt,
	})
	if err != nil {
		return nil, fail(err, "Offre", "enregistrement de l'offre")
	}
	res := oapi.OfferUpsertResult{Created: created, Offer: toOffer(o)}
	if created {
		return oapi.UpsertOffer201JSONResponse(res), nil
	}
	return oapi.UpsertOffer200JSONResponse(res), nil
}

func (s *Server) OfferExists(ctx context.Context, req oapi.OfferExistsRequestObject) (oapi.OfferExistsResponseObject, error) {
	u, err := store.NormalizeURL(req.Params.Url)
	if err != nil {
		return nil, problem.New(http.StatusBadRequest, "URL invalide")
	}
	o, err := s.store.GetOfferByURL(ctx, u)
	if errors.Is(err, store.ErrNotFound) {
		return oapi.OfferExists200JSONResponse(oapi.OfferExistsResult{Exists: false}), nil
	}
	if err != nil {
		return nil, fail(err, "Offre", "recherche de l'offre")
	}
	offer := toOffer(o)
	return oapi.OfferExists200JSONResponse(oapi.OfferExistsResult{Exists: true, Offer: &offer}), nil
}

func (s *Server) GetOffer(ctx context.Context, req oapi.GetOfferRequestObject) (oapi.GetOfferResponseObject, error) {
	o, err := s.store.GetOffer(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Offre", "lecture de l'offre")
	}
	return oapi.GetOffer200JSONResponse(toOffer(o)), nil
}

func (s *Server) UpdateOffer(ctx context.Context, req oapi.UpdateOfferRequestObject) (oapi.UpdateOfferResponseObject, error) {
	b := req.Body
	var tech []string
	if b.Tech != nil {
		tech = *b.Tech
	}
	o, err := s.store.UpdateOfferFields(ctx, store.UpdateOfferFieldsParams{
		ID: req.Id, Title: b.Title, CompanyName: b.CompanyName, City: b.City,
		Remote: castPtr[store.OfferRemote](b.Remote), Kind: castPtr[store.OfferKind](b.Kind), Source: b.Source,
		PublishedOn: toTime(b.PublishedOn), StartOn: toTime(b.StartOn), DurationMonths: toInt32(b.DurationMonths),
		Description: b.Description, Tech: tech, Score: toInt32(b.Score), ScoreReason: b.ScoreReason, Level: b.Level,
	})
	if err != nil {
		return nil, fail(err, "Offre", "mise à jour de l'offre")
	}
	return oapi.UpdateOffer200JSONResponse(toOffer(o)), nil
}

func (s *Server) RetainOffer(ctx context.Context, req oapi.RetainOfferRequestObject) (oapi.RetainOfferResponseObject, error) {
	o, a, err := s.store.RetainOffer(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Offre", "conservation de l'offre")
	}
	return oapi.RetainOffer201JSONResponse(oapi.RetainResult{Offer: toOffer(o), Application: toApplication(a)}), nil
}

func (s *Server) DiscardOffer(ctx context.Context, req oapi.DiscardOfferRequestObject) (oapi.DiscardOfferResponseObject, error) {
	reason := strings.TrimSpace(req.Body.Reason)
	if reason == "" {
		return nil, problem.Unprocessable(problem.Field{Field: "reason", Message: "raison obligatoire"})
	}
	o, err := s.store.DiscardOffer(ctx, req.Id, reason)
	if err != nil {
		return nil, fail(err, "Offre", "rejet de l'offre")
	}
	return oapi.DiscardOffer200JSONResponse(toOffer(o)), nil
}

func (s *Server) ExpireOffer(ctx context.Context, req oapi.ExpireOfferRequestObject) (oapi.ExpireOfferResponseObject, error) {
	o, err := s.store.ExpireOffer(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Offre", "expiration de l'offre")
	}
	return oapi.ExpireOffer200JSONResponse(toOffer(o)), nil
}
