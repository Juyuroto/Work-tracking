package server

import (
	"net/http"
	"testing"
	"time"
)

const (
	companiesPath    = "/api/v1/companies"
	contactsPath     = "/api/v1/contacts"
	applicationsPath = "/api/v1/applications"
	interactionsPath = "/api/v1/interactions"
)

func TestCompaniesCRUD(t *testing.T) {
	e := newEnv(t)
	c := e.session()

	created := e.ok(c, http.MethodPost, companiesPath, obj{"name": "Acme", "sector": "Cloud", "city": "Bordeaux"}, http.StatusCreated)
	id := idOf(created)
	if created["sector"] != "Cloud" || created["created_at"] == nil {
		t.Fatalf("création: %v", created)
	}
	got := e.ok(c, http.MethodGet, pathOf(companiesPath, id), nil, http.StatusOK)
	if got["name"] != "Acme" {
		t.Fatalf("lecture: %v", got)
	}

	put := e.ok(c, http.MethodPut, pathOf(companiesPath, id), obj{"name": "Acme SA", "city": "Mérignac"}, http.StatusOK)
	if _, has := put["sector"]; has || put["name"] != "Acme SA" || put["city"] != "Mérignac" {
		t.Fatalf("PUT doit vider le champ absent: %v", put)
	}

	e.company(c, "Zeta")
	list := e.ok(c, http.MethodGet, companiesPath+"?q=ZET", nil, http.StatusOK)
	if len(itemIDs(list)) != 1 {
		t.Fatalf("filtre q: %v", list)
	}

	e.ok(c, http.MethodDelete, pathOf(companiesPath, id), nil, http.StatusNoContent)
	e.bad(c, http.MethodGet, pathOf(companiesPath, id), nil, http.StatusNotFound)
	e.bad(c, http.MethodDelete, pathOf(companiesPath, id), nil, http.StatusNotFound)
}

func TestCompaniesErrors(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	id := e.company(c, "Acme")
	other := e.company(c, "Beta")

	e.bad(c, http.MethodPost, companiesPath, obj{"name": "ACME"}, http.StatusConflict)
	e.bad(c, http.MethodPut, pathOf(companiesPath, other), obj{"name": "acme"}, http.StatusConflict)
	e.ok(c, http.MethodPut, pathOf(companiesPath, id), obj{"name": "ACME"}, http.StatusOK)
	e.bad(c, http.MethodPut, pathOf(companiesPath, 999), obj{"name": "X"}, http.StatusNotFound)
	e.badField(c, http.MethodPost, companiesPath, obj{"name": ""}, "name")
	e.badField(c, http.MethodPost, companiesPath, obj{}, "name")
	e.badField(c, http.MethodPost, companiesPath, obj{"name": 12}, "name")
	e.bad(c, http.MethodPost, companiesPath, "{pas du json", http.StatusBadRequest)
	e.bad(c, http.MethodGet, companiesPath+"/abc", nil, http.StatusBadRequest)
	e.bad(c, http.MethodGet, companiesPath+"?limit=201", nil, http.StatusBadRequest)
	e.bad(c, http.MethodGet, companiesPath+"?limit=x", nil, http.StatusBadRequest)
	e.bad(c, http.MethodGet, companiesPath+"?cursor=bidon", nil, http.StatusBadRequest)
	e.bad(c, http.MethodGet, companiesPath+"?cursor=", nil, http.StatusBadRequest)
}

func TestListsPaginate(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	var companies []int64
	for _, n := range []string{"A", "B", "C", "D", "E"} {
		companies = append(companies, e.company(c, n))
	}
	for _, n := range []string{"a", "b", "c", "d", "e"} {
		e.ok(c, http.MethodPost, contactsPath, obj{"name": n, "company_id": companies[0]}, http.StatusCreated)
	}
	var apps []int64
	for _, n := range []string{"1", "2", "3", "4", "5"} {
		apps = append(apps, idOf(e.application(c, companies[0], n)))
	}
	for range 5 {
		e.ok(c, http.MethodPost, interactionsPath,
			obj{"application_id": apps[0], "happened_on": "2026-12-01", "kind": "mail"}, http.StatusCreated)
	}
	for range 5 {
		e.ok(c, http.MethodPost, "/api/v1/agent-runs", obj{"kind": "matin"}, http.StatusCreated)
	}

	for _, tc := range []struct {
		path string
		want []int64
	}{
		{companiesPath, []int64{1, 2, 3, 4, 5}},
		{contactsPath, []int64{1, 2, 3, 4, 5}},
		{applicationsPath, []int64{1, 2, 3, 4, 5}},
		{interactionsPath, []int64{1, 2, 3, 4, 5}},
		{"/api/v1/agent-runs", []int64{5, 4, 3, 2, 1}},
		{"/api/v1/tokens", nil},
	} {
		t.Run(tc.path, func(t *testing.T) {
			ids, pages := e.walk(c, tc.path, 2)
			wantIDs(t, ids, tc.want...)
			if want := (len(tc.want) + 1) / 2; len(tc.want) > 0 && pages != want {
				t.Fatalf("pages = %d, attendu %d", pages, want)
			}
		})
	}

	exact := e.ok(c, http.MethodGet, companiesPath+"?limit=5", nil, http.StatusOK)
	if exact["next_cursor"] != nil {
		t.Fatalf("limit égale au total: next_cursor doit être null: %v", exact)
	}
}

func TestContacts(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")

	created := e.ok(c, http.MethodPost, contactsPath,
		obj{"name": "Alice", "company_id": company, "role": "RH", "email": "a@example.test"}, http.StatusCreated)
	id := idOf(created)
	e.ok(c, http.MethodPost, contactsPath, obj{"name": "Bob"}, http.StatusCreated)

	e.badField(c, http.MethodPost, contactsPath, obj{"name": "X", "company_id": 999}, "company_id")
	e.badField(c, http.MethodPut, pathOf(contactsPath, id), obj{"name": "X", "company_id": 999}, "company_id")
	e.badField(c, http.MethodPost, contactsPath, obj{"company_id": company}, "name")

	put := e.ok(c, http.MethodPut, pathOf(contactsPath, id), obj{"name": "Alice B", "company_id": company}, http.StatusOK)
	if _, has := put["role"]; has || put["name"] != "Alice B" {
		t.Fatalf("PUT: %v", put)
	}

	byCompany := e.ok(c, http.MethodGet, contactsPath+"?company_id="+formatID(company), nil, http.StatusOK)
	wantIDs(t, itemIDs(byCompany), id)
	byQ := e.ok(c, http.MethodGet, contactsPath+"?q=bob", nil, http.StatusOK)
	if len(itemIDs(byQ)) != 1 {
		t.Fatalf("filtre q: %v", byQ)
	}

	e.ok(c, http.MethodDelete, pathOf(companiesPath, company), nil, http.StatusNoContent)
	after := e.ok(c, http.MethodGet, pathOf(contactsPath, id), nil, http.StatusOK)
	if _, has := after["company_id"]; has {
		t.Fatalf("suppression de l'entreprise: company_id doit être vidé: %v", after)
	}

	e.ok(c, http.MethodDelete, pathOf(contactsPath, id), nil, http.StatusNoContent)
	e.bad(c, http.MethodGet, pathOf(contactsPath, id), nil, http.StatusNotFound)
	e.bad(c, http.MethodPut, pathOf(contactsPath, id), obj{"name": "X"}, http.StatusNotFound)
	e.bad(c, http.MethodDelete, pathOf(contactsPath, id), nil, http.StatusNotFound)
}

func TestApplications(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")
	other := e.company(c, "Beta")

	app := e.application(c, company, "Stage réseau")
	id := idOf(app)
	if app["status"] != "a_postuler" {
		t.Fatalf("statut par défaut: %v", app)
	}

	e.badField(c, http.MethodPost, applicationsPath, obj{"company_id": 999, "title": "x", "kind": "stage"}, "company_id")
	e.badField(c, http.MethodPost, applicationsPath, obj{"company_id": company, "title": "x", "kind": "stage", "offer_id": 999}, "offer_id")
	e.badField(c, http.MethodPost, applicationsPath, obj{"company_id": company, "title": "x", "kind": "inconnu"}, "kind")
	e.badField(c, http.MethodPost, applicationsPath, obj{"company_id": company, "kind": "stage"}, "title")
	e.badField(c, http.MethodPost, applicationsPath,
		obj{"company_id": company, "title": "x", "kind": "stage", "applied_on": "2026-13-45"}, "applied_on")
	e.badField(c, http.MethodPut, pathOf(applicationsPath, id), obj{"company_id": 999, "title": "x", "kind": "stage"}, "company_id")
	e.bad(c, http.MethodPut, pathOf(applicationsPath, 999), obj{"company_id": company, "title": "x", "kind": "stage"}, http.StatusNotFound)

	e.ok(c, http.MethodPut, pathOf(applicationsPath, id), obj{
		"company_id": company, "title": "Alternance", "kind": "alternance", "status": "relancee",
		"notes": "n", "next_action": "relancer", "next_action_on": "2026-12-20",
	}, http.StatusOK)
	put := e.ok(c, http.MethodPut, pathOf(applicationsPath, id), obj{"company_id": company, "title": "Alternance 2", "kind": "alternance"}, http.StatusOK)
	for _, k := range []string{"notes", "next_action", "next_action_on"} {
		if _, has := put[k]; has {
			t.Fatalf("PUT doit vider %s: %v", k, put)
		}
	}
	if put["status"] != "a_postuler" {
		t.Fatalf("PUT sans statut: %v", put)
	}

	second := idOf(e.application(c, other, "Autre"))
	e.ok(c, http.MethodPatch, pathOf(applicationsPath, second)+"/status", obj{"status": "refus"}, http.StatusOK)
	byStatus := e.ok(c, http.MethodGet, applicationsPath+"?status=refus", nil, http.StatusOK)
	wantIDs(t, itemIDs(byStatus), second)
	byCompany := e.ok(c, http.MethodGet, applicationsPath+"?company_id="+formatID(company), nil, http.StatusOK)
	wantIDs(t, itemIDs(byCompany), id)
	e.bad(c, http.MethodGet, applicationsPath+"?status=inconnu", nil, http.StatusBadRequest)

	e.ok(c, http.MethodDelete, pathOf(applicationsPath, id), nil, http.StatusNoContent)
	e.bad(c, http.MethodGet, pathOf(applicationsPath, id), nil, http.StatusNotFound)
	e.bad(c, http.MethodDelete, pathOf(applicationsPath, id), nil, http.StatusNotFound)
}

func TestApplicationStatusSetsAppliedOn(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")
	e.freeze(time.Date(2026, 12, 9, 23, 30, 0, 0, time.UTC))

	id := idOf(e.application(c, company, "Stage"))
	path := pathOf(applicationsPath, id) + "/status"

	sent := e.ok(c, http.MethodPatch, path, obj{"status": "envoyee"}, http.StatusOK)
	if sent["applied_on"] != "2026-12-10" || sent["status"] != "envoyee" {
		t.Fatalf("applied_on doit être la date Europe/Paris: %v", sent)
	}

	e.freeze(time.Date(2026, 12, 15, 10, 0, 0, 0, time.UTC))
	e.ok(c, http.MethodPatch, path, obj{"status": "relancee"}, http.StatusOK)
	again := e.ok(c, http.MethodPatch, path, obj{"status": "envoyee"}, http.StatusOK)
	if again["applied_on"] != "2026-12-10" {
		t.Fatalf("applied_on déjà posé, ne change pas: %v", again)
	}

	explicit := e.ok(c, http.MethodPost, applicationsPath,
		obj{"company_id": company, "title": "x", "kind": "stage", "applied_on": "2026-11-01"}, http.StatusCreated)
	kept := e.ok(c, http.MethodPatch, pathOf(applicationsPath, idOf(explicit))+"/status", obj{"status": "envoyee"}, http.StatusOK)
	if kept["applied_on"] != "2026-11-01" {
		t.Fatalf("applied_on explicite conservé: %v", kept)
	}

	e.badField(c, http.MethodPatch, path, obj{"status": "inconnu"}, "status")
	e.badField(c, http.MethodPatch, path, obj{}, "status")
	e.bad(c, http.MethodPatch, pathOf(applicationsPath, 999)+"/status", obj{"status": "refus"}, http.StatusNotFound)
}

func TestInteractions(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")
	app := idOf(e.application(c, company, "Stage"))
	contact := idOf(e.ok(c, http.MethodPost, contactsPath, obj{"name": "Alice"}, http.StatusCreated))

	created := e.ok(c, http.MethodPost, interactionsPath, obj{
		"application_id": app, "contact_id": contact, "happened_on": "2026-12-01", "kind": "appel", "summary": "premier échange",
	}, http.StatusCreated)
	id := idOf(created)
	if created["happened_on"] != "2026-12-01" {
		t.Fatalf("création: %v", created)
	}

	e.badField(c, http.MethodPost, interactionsPath, obj{"application_id": 999, "happened_on": "2026-12-01", "kind": "mail"}, "application_id")
	e.badField(c, http.MethodPost, interactionsPath,
		obj{"application_id": app, "contact_id": 999, "happened_on": "2026-12-01", "kind": "mail"}, "contact_id")
	e.badField(c, http.MethodPost, interactionsPath, obj{"application_id": app, "kind": "mail"}, "happened_on")
	e.badField(c, http.MethodPost, interactionsPath, obj{"application_id": app, "happened_on": "hier", "kind": "mail"}, "happened_on")
	e.badField(c, http.MethodPut, pathOf(interactionsPath, id),
		obj{"application_id": 999, "happened_on": "2026-12-01", "kind": "mail"}, "application_id")

	put := e.ok(c, http.MethodPut, pathOf(interactionsPath, id),
		obj{"application_id": app, "happened_on": "2026-12-02", "kind": "mail"}, http.StatusOK)
	if _, has := put["summary"]; has || put["happened_on"] != "2026-12-02" {
		t.Fatalf("PUT: %v", put)
	}
	if _, has := put["contact_id"]; has {
		t.Fatalf("PUT doit vider contact_id: %v", put)
	}

	e.ok(c, http.MethodPut, pathOf(interactionsPath, id),
		obj{"application_id": app, "contact_id": contact, "happened_on": "2026-12-02", "kind": "mail"}, http.StatusOK)
	byApp := e.ok(c, http.MethodGet, interactionsPath+"?application_id="+formatID(app), nil, http.StatusOK)
	wantIDs(t, itemIDs(byApp), id)
	byContact := e.ok(c, http.MethodGet, interactionsPath+"?contact_id="+formatID(contact), nil, http.StatusOK)
	wantIDs(t, itemIDs(byContact), id)
	none := e.ok(c, http.MethodGet, interactionsPath+"?application_id=999", nil, http.StatusOK)
	wantIDs(t, itemIDs(none))

	e.ok(c, http.MethodDelete, pathOf(contactsPath, contact), nil, http.StatusNoContent)
	if after := e.ok(c, http.MethodGet, pathOf(interactionsPath, id), nil, http.StatusOK); after["contact_id"] != nil {
		t.Fatalf("suppression du contact: contact_id doit être vidé: %v", after)
	}

	e.bad(c, http.MethodGet, pathOf(interactionsPath, 999), nil, http.StatusNotFound)
	e.bad(c, http.MethodPut, pathOf(interactionsPath, 999), obj{"application_id": app, "happened_on": "2026-12-02", "kind": "mail"}, http.StatusNotFound)
	e.bad(c, http.MethodDelete, pathOf(interactionsPath, 999), nil, http.StatusNotFound)
}

func TestDeleteCompanyCascades(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	company := e.company(c, "Acme")
	app := idOf(e.application(c, company, "Stage"))
	interaction := idOf(e.ok(c, http.MethodPost, interactionsPath,
		obj{"application_id": app, "happened_on": "2026-12-01", "kind": "mail"}, http.StatusCreated))

	e.ok(c, http.MethodDelete, pathOf(companiesPath, company), nil, http.StatusNoContent)
	e.bad(c, http.MethodGet, pathOf(applicationsPath, app), nil, http.StatusNotFound)
	e.bad(c, http.MethodGet, pathOf(interactionsPath, interaction), nil, http.StatusNotFound)
}

func TestDeleteApplicationCascadesInteractions(t *testing.T) {
	e := newEnv(t)
	c := e.session()
	app := idOf(e.application(c, e.company(c, "Acme"), "Stage"))
	interaction := idOf(e.ok(c, http.MethodPost, interactionsPath,
		obj{"application_id": app, "happened_on": "2026-12-01", "kind": "mail"}, http.StatusCreated))

	e.ok(c, http.MethodDelete, pathOf(applicationsPath, app), nil, http.StatusNoContent)
	e.bad(c, http.MethodGet, pathOf(interactionsPath, interaction), nil, http.StatusNotFound)
}

func TestCRUDRequiresSession(t *testing.T) {
	e := newEnv(t)
	for _, path := range []string{companiesPath, contactsPath, applicationsPath, interactionsPath, "/api/v1/offers", "/api/v1/profile", "/api/v1/agent-runs", "/api/v1/dashboard"} {
		wantProblem(t, e.do(http.MethodGet, path, ""), http.StatusUnauthorized)
	}
}
