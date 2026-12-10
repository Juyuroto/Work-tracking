package oapi_test

import (
	"net/http"
	"strings"
	"testing"

	"github.com/getkin/kin-openapi/openapi3"
)

const specPath = "../../../../openapi/openapi.yaml"

func TestSpecValid(t *testing.T) {
	doc, err := openapi3.NewLoader().LoadFromFile(specPath)
	if err != nil {
		t.Fatalf("chargement: %v", err)
	}
	if err := doc.Validate(t.Context()); err != nil {
		t.Fatalf("validation: %v", err)
	}
}

func TestEveryOperationHasSecurity(t *testing.T) {
	doc, err := openapi3.NewLoader().LoadFromFile(specPath)
	if err != nil {
		t.Fatalf("chargement: %v", err)
	}
	for path, item := range doc.Paths.Map() {
		if !strings.HasPrefix(path, "/api/v1/") {
			t.Errorf("chemin hors /api/v1 : %s", path)
		}
		for method, op := range item.Operations() {
			if op.Security == nil {
				t.Errorf("%s %s : sécurité non déclarée", method, path)
				continue
			}
			public := len(*op.Security) == 0
			if public && (method != http.MethodPost || path != "/api/v1/auth/login") {
				t.Errorf("%s %s : opération publique inattendue", method, path)
			}
		}
	}
}

func TestDecisionsAreSessionOnly(t *testing.T) {
	doc, err := openapi3.NewLoader().LoadFromFile(specPath)
	if err != nil {
		t.Fatalf("chargement: %v", err)
	}
	for _, p := range []string{"/api/v1/offers/{id}/retain", "/api/v1/offers/{id}/discard"} {
		op := doc.Paths.Value(p).Post
		for _, req := range *op.Security {
			if _, ok := req["bearerAuth"]; ok {
				t.Errorf("%s accepte le bearer", p)
			}
		}
	}
}

func TestBearerAlwaysDeclaresScopes(t *testing.T) {
	doc, err := openapi3.NewLoader().LoadFromFile(specPath)
	if err != nil {
		t.Fatalf("chargement: %v", err)
	}
	for path, item := range doc.Paths.Map() {
		for method, op := range item.Operations() {
			if op.Security == nil {
				continue
			}
			for _, req := range *op.Security {
				if scopes, ok := req["bearerAuth"]; ok && len(scopes) == 0 {
					t.Errorf("%s %s : bearerAuth sans scope", method, path)
				}
			}
		}
	}
}
