package server

import (
	"context"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const dashboardNewOffers = 50

var (
	applicationStatuses = []store.ApplicationStatus{
		store.ApplicationStatusAPostuler, store.ApplicationStatusEnvoyee, store.ApplicationStatusRelancee,
		store.ApplicationStatusEntretien, store.ApplicationStatusOffre, store.ApplicationStatusRefus,
		store.ApplicationStatusSansReponse,
	}
	offerStatuses = []store.OfferStatus{
		store.OfferStatusNouvelle, store.OfferStatusRetenue, store.OfferStatusEcartee, store.OfferStatusExpiree,
	}
)

func (s *Server) GetDashboard(ctx context.Context, _ oapi.GetDashboardRequestObject) (oapi.GetDashboardResponseObject, error) {
	appCounts, err := s.store.CountApplicationsByStatus(ctx)
	if err != nil {
		return nil, fail(err, "Tableau de bord", "compteurs des candidatures")
	}
	offerCounts, err := s.store.CountOffersByStatus(ctx)
	if err != nil {
		return nil, fail(err, "Tableau de bord", "compteurs des offres")
	}
	newOffers, err := s.store.ListNewOffersAboveThreshold(ctx, dashboardNewOffers)
	if err != nil {
		return nil, fail(err, "Tableau de bord", "offres au-dessus du seuil")
	}
	due, err := s.store.ListDueFollowups(ctx, store.ListDueFollowupsParams{Today: s.today(), MaxRows: dashboardNewOffers})
	if err != nil {
		return nil, fail(err, "Tableau de bord", "relances dues")
	}

	d := oapi.Dashboard{
		ApplicationsByStatus: make(map[string]int, len(applicationStatuses)),
		OffersByStatus:       make(map[string]int, len(offerStatuses)),
		NewOffers:            make([]oapi.Offer, len(newOffers)),
		DueFollowups:         make([]oapi.Application, len(due)),
	}
	for _, st := range applicationStatuses {
		d.ApplicationsByStatus[string(st)] = 0
	}
	for _, st := range offerStatuses {
		d.OffersByStatus[string(st)] = 0
	}
	for _, c := range appCounts {
		d.ApplicationsByStatus[string(c.Status)] = int(c.Total)
	}
	for _, c := range offerCounts {
		d.OffersByStatus[string(c.Status)] = int(c.Total)
	}
	for i, o := range newOffers {
		d.NewOffers[i] = toOffer(o)
	}
	for i, a := range due {
		d.DueFollowups[i] = toApplication(a)
	}
	return oapi.GetDashboard200JSONResponse(d), nil
}
