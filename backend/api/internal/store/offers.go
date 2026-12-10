package store

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"strings"

	"github.com/jackc/pgx/v5"
)

var trackingParams = map[string]bool{
	"gclid": true, "fbclid": true, "msclkid": true, "dclid": true, "yclid": true,
	"gbraid": true, "wbraid": true, "srsltid": true, "igshid": true,
	"mc_cid": true, "mc_eid": true, "_hsenc": true, "_hsmi": true, "_ga": true,
}

func NormalizeURL(raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return "", fmt.Errorf("%w: %w", ErrInvalidURL, err)
	}
	u.Scheme = strings.ToLower(u.Scheme)
	if (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" {
		return "", ErrInvalidURL
	}
	host, port := strings.ToLower(u.Hostname()), u.Port()
	if strings.Contains(host, ":") {
		host = "[" + host + "]"
	}
	defaultPort := (port == "80" && u.Scheme == "http") || (port == "443" && u.Scheme == "https")
	if port != "" && !defaultPort {
		host += ":" + port
	}
	u.Host, u.User = host, nil
	u.Fragment, u.RawFragment = "", ""
	u.Path, u.RawPath = strings.TrimRight(u.Path, "/"), strings.TrimRight(u.RawPath, "/")
	q := u.Query()
	for k := range q {
		if strings.HasPrefix(strings.ToLower(k), "utm_") || trackingParams[strings.ToLower(k)] {
			q.Del(k)
		}
	}
	u.RawQuery = q.Encode()
	return u.String(), nil
}

func Fingerprint(company, title string, city *string) string {
	norm := func(s string) string { return strings.Join(strings.Fields(strings.ToLower(s)), " ") }
	c := ""
	if city != nil {
		c = *city
	}
	sum := sha256.Sum256([]byte(norm(company) + "\x00" + norm(title) + "\x00" + norm(c)))
	return hex.EncodeToString(sum[:])
}

func (o Offer) ScoreKey() int32 {
	if o.Score == nil {
		return -1
	}
	return *o.Score
}

func (s *Store) UpsertOffer(ctx context.Context, p InsertOfferParams) (Offer, bool, error) {
	var err error
	if p.Url, err = NormalizeURL(p.Url); err != nil {
		return Offer{}, false, err
	}
	p.Fingerprint = Fingerprint(p.CompanyName, p.Title, p.City)

	var (
		offer   Offer
		created bool
	)
	err = s.inTx(ctx, func(q *Queries) error {
		if err := q.LockOfferUpsert(ctx); err != nil {
			return err
		}
		existing, err := q.GetOfferByURL(ctx, p.Url)
		if errors.Is(err, pgx.ErrNoRows) {
			existing, err = q.GetOfferByFingerprint(ctx, p.Fingerprint)
		}
		switch {
		case err == nil:
			offer, err = q.UpdateOfferFields(ctx, UpdateOfferFieldsParams{
				ID: existing.ID, Title: &p.Title, CompanyName: &p.CompanyName, City: p.City, Remote: p.Remote,
				Source: &p.Source, PublishedOn: p.PublishedOn, StartOn: p.StartOn, DurationMonths: p.DurationMonths,
				Description: p.Description, Tech: p.Tech, Score: p.Score, ScoreReason: p.ScoreReason, Level: p.Level,
			})
			return err
		case errors.Is(err, pgx.ErrNoRows):
			created = true
			offer, err = q.InsertOffer(ctx, p)
			return err
		default:
			return err
		}
	})
	if err != nil {
		return Offer{}, false, err
	}
	return offer, created, nil
}

func transitionErr(ctx context.Context, q *Queries, id int64) error {
	if _, err := q.GetOffer(ctx, id); err != nil {
		return err
	}
	return ErrConflict
}

func (s *Store) RetainOffer(ctx context.Context, id int64) (Offer, Application, error) {
	var (
		offer Offer
		app   Application
	)
	err := s.inTx(ctx, func(q *Queries) error {
		var err error
		if offer, err = q.MarkOfferRetained(ctx, id); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return transitionErr(ctx, q, id)
			}
			return err
		}
		companyID, err := q.EnsureCompany(ctx, EnsureCompanyParams{Name: offer.CompanyName, City: offer.City})
		if err != nil {
			return err
		}
		url := offer.Url
		app, err = q.CreateApplication(ctx, CreateApplicationParams{
			CompanyID: companyID, OfferID: &offer.ID, Title: offer.Title, Kind: ApplicationKind(offer.Kind), Url: &url,
		})
		return err
	})
	if err != nil {
		return Offer{}, Application{}, err
	}
	return offer, app, nil
}

func (s *Store) DiscardOffer(ctx context.Context, id int64, reason string) (Offer, error) {
	o, err := s.MarkOfferDiscarded(ctx, MarkOfferDiscardedParams{ID: id, DiscardReason: &reason})
	if errors.Is(err, pgx.ErrNoRows) {
		return Offer{}, transitionErr(ctx, s.Queries, id)
	}
	return o, err
}

func (s *Store) ExpireOffer(ctx context.Context, id int64) (Offer, error) {
	o, err := s.MarkOfferExpired(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Offer{}, transitionErr(ctx, s.Queries, id)
	}
	return o, err
}

func (s *Store) FinishAgentRun(ctx context.Context, p MarkAgentRunFinishedParams) (AgentRun, error) {
	r, err := s.MarkAgentRunFinished(ctx, p)
	if errors.Is(err, pgx.ErrNoRows) {
		if _, err := s.GetAgentRun(ctx, p.ID); err != nil {
			return AgentRun{}, err
		}
		return AgentRun{}, ErrConflict
	}
	return r, err
}

func (s *Store) RequestAgentRun(ctx context.Context) (AgentRunRequest, bool, error) {
	for range 3 {
		r, err := s.InsertAgentRunRequest(ctx)
		if err == nil {
			return r, true, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return AgentRunRequest{}, false, err
		}
		r, err = s.GetPendingAgentRunRequest(ctx)
		if err == nil {
			return r, false, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return AgentRunRequest{}, false, err
		}
	}
	return AgentRunRequest{}, false, ErrConflict
}
