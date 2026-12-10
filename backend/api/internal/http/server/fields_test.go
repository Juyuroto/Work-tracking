package server

import (
	"net/http"
	"testing"
	"time"
)

func TestCreateApplicationSetsAppliedOnWhenSent(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")
	e.freeze(time.Date(2026, 12, 9, 23, 30, 0, 0, time.UTC))

	created := e.ok(c, http.MethodPost, applicationsPath,
		obj{"company_id": company, "title": "x", "kind": "stage", "status": "envoyee"}, http.StatusCreated)
	if created["applied_on"] != "2026-12-10" {
		t.Fatalf("POST envoyee sans date: %v", created)
	}
	explicit := e.ok(c, http.MethodPost, applicationsPath,
		obj{"company_id": company, "title": "x", "kind": "stage", "status": "envoyee", "applied_on": "2026-11-01"}, http.StatusCreated)
	if explicit["applied_on"] != "2026-11-01" {
		t.Fatalf("date explicite conservée: %v", explicit)
	}
	draft := e.application(c, company, "y")
	if _, has := draft["applied_on"]; has {
		t.Fatalf("a_postuler sans date: %v", draft)
	}
	put := e.ok(c, http.MethodPut, pathOf(applicationsPath, idOf(draft)),
		obj{"company_id": company, "title": "y", "kind": "stage", "status": "envoyee"}, http.StatusOK)
	if put["applied_on"] != "2026-12-10" {
		t.Fatalf("PUT envoyee sans date: %v", put)
	}
}

func TestURLAndEmailValidation(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")
	existingContact := idOf(e.ok(c, http.MethodPost, contactsPath, obj{"name": "Jeanne"}, http.StatusCreated))
	existingApp := idOf(e.application(c, company, "z"))

	for _, bad := range []string{"nuagique.example", "ftp://nuagique.example", "https://", "//nuagique.example", "javascript:alert(1)"} {
		e.badField(c, http.MethodPost, companiesPath, obj{"name": "B", "website": bad}, "website")
		e.badField(c, http.MethodPut, pathOf(companiesPath, company), obj{"name": "Acme", "website": bad}, "website")
		e.badField(c, http.MethodPost, contactsPath, obj{"name": "J", "linkedin": bad}, "linkedin")
		e.badField(c, http.MethodPut, pathOf(contactsPath, existingContact), obj{"name": "J", "linkedin": bad}, "linkedin")
		e.badField(c, http.MethodPost, applicationsPath, obj{"company_id": company, "title": "x", "kind": "stage", "url": bad}, "url")
		e.badField(c, http.MethodPut, pathOf(applicationsPath, existingApp), obj{"company_id": company, "title": "x", "kind": "stage", "url": bad}, "url")
	}
	for _, bad := range []string{"jeanne@", "jeanne", "Jeanne <jeanne@example.test>", "<jeanne@example.test>", "a b@example.test"} {
		e.badField(c, http.MethodPost, contactsPath, obj{"name": "J", "email": bad}, "email")
		e.badField(c, http.MethodPut, pathOf(contactsPath, existingContact), obj{"name": "J", "email": bad}, "email")
	}

	e.ok(c, http.MethodPost, companiesPath, obj{"name": "Ok", "website": "https://nuagique.example/fr"}, http.StatusCreated)
	e.ok(c, http.MethodPost, contactsPath, obj{
		"name": "J", "email": "jeanne@example.test", "linkedin": "http://www.linkedin.com/in/jeanne",
	}, http.StatusCreated)
	e.ok(c, http.MethodPost, applicationsPath,
		obj{"company_id": company, "title": "x", "kind": "stage", "url": "https://nuagique.example/o/1"}, http.StatusCreated)
}
