package server

import (
	"context"
	"net/http"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func toContact(c store.Contact) oapi.Contact {
	return oapi.Contact{
		Id: c.ID, CompanyId: c.CompanyID, Name: c.Name, Role: c.Role, Email: c.Email, Phone: c.Phone,
		Linkedin: c.Linkedin, Source: c.Source, Notes: c.Notes, CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt,
	}
}

func (s *Server) ListContacts(ctx context.Context, req oapi.ListContactsRequestObject) (oapi.ListContactsResponseObject, error) {
	limit, cur, err := pageParams(req.Params.Cursor, req.Params.Limit)
	if err != nil {
		return nil, err
	}
	rows, err := s.store.ListContacts(ctx, store.ListContactsParams{
		Limit: fetchSize(limit), AfterID: cur.afterID(), CompanyID: req.Params.CompanyId, Q: req.Params.Q,
	})
	if err != nil {
		return nil, fail(err, "Contact", "liste des contacts")
	}
	items, next := paginate(rows, limit, toContact, func(c store.Contact) cursor { return cursor{ID: c.ID} })
	return oapi.ListContacts200JSONResponse(oapi.ContactPage{Items: items, NextCursor: next}), nil
}

func (s *Server) CreateContact(ctx context.Context, req oapi.CreateContactRequestObject) (oapi.CreateContactResponseObject, error) {
	b := req.Body
	if err := invalid(emailField("email", b.Email), urlField("linkedin", b.Linkedin)); err != nil {
		return nil, err
	}
	c, err := s.store.CreateContact(ctx, store.CreateContactParams{
		CompanyID: b.CompanyId, Name: b.Name, Role: b.Role, Email: b.Email, Phone: b.Phone,
		Linkedin: b.Linkedin, Source: b.Source, Notes: b.Notes,
	})
	if err != nil {
		return nil, fail(err, "Contact", "création du contact", "company_id")
	}
	return oapi.CreateContact201JSONResponse(toContact(c)), nil
}

func (s *Server) GetContact(ctx context.Context, req oapi.GetContactRequestObject) (oapi.GetContactResponseObject, error) {
	c, err := s.store.GetContact(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Contact", "lecture du contact")
	}
	return oapi.GetContact200JSONResponse(toContact(c)), nil
}

func (s *Server) UpdateContact(ctx context.Context, req oapi.UpdateContactRequestObject) (oapi.UpdateContactResponseObject, error) {
	b := req.Body
	if err := invalid(emailField("email", b.Email), urlField("linkedin", b.Linkedin)); err != nil {
		return nil, err
	}
	c, err := s.store.UpdateContact(ctx, store.UpdateContactParams{
		ID: req.Id, CompanyID: b.CompanyId, Name: b.Name, Role: b.Role, Email: b.Email, Phone: b.Phone,
		Linkedin: b.Linkedin, Source: b.Source, Notes: b.Notes,
	})
	if err != nil {
		return nil, fail(err, "Contact", "mise à jour du contact", "company_id")
	}
	return oapi.UpdateContact200JSONResponse(toContact(c)), nil
}

func (s *Server) DeleteContact(ctx context.Context, req oapi.DeleteContactRequestObject) (oapi.DeleteContactResponseObject, error) {
	n, err := s.store.DeleteContact(ctx, req.Id)
	if err != nil {
		return nil, fail(err, "Contact", "suppression du contact")
	}
	if n == 0 {
		return nil, problem.New(http.StatusNotFound, "Contact introuvable")
	}
	return oapi.DeleteContact204Response{}, nil
}
