package server

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/getkin/kin-openapi/openapi3filter"
	"github.com/getkin/kin-openapi/routers/legacy"

	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
)

func newValidator(doc *openapi3.T) (func(http.Handler) http.Handler, error) {
	router, err := legacy.NewRouter(doc)
	if err != nil {
		return nil, err
	}
	opts := &openapi3filter.Options{
		AuthenticationFunc:  openapi3filter.NoopAuthenticationFunc,
		SkipSettingDefaults: true,
		MultiError:          true,
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			route, params, err := router.FindRoute(r)
			if err != nil {
				slog.WarnContext(r.Context(), "opération absente du contrat", "method", r.Method, "path", r.URL.Path, "error", err)
				next.ServeHTTP(w, r)
				return
			}
			err = openapi3filter.ValidateRequest(r.Context(), &openapi3filter.RequestValidationInput{
				Request: r, PathParams: params, Route: route, Options: opts,
			})
			if err != nil {
				problem.Write(w, r, validationProblem(err))
				return
			}
			next.ServeHTTP(w, r)
		})
	}, nil
}

func validationProblem(err error) *problem.Error {
	var fields []problem.Field
	if !bodyViolations(err, &fields) || len(fields) == 0 {
		return problem.New(http.StatusBadRequest, "Requête invalide")
	}
	return problem.Unprocessable(fields...)
}

func bodyViolations(err error, fields *[]problem.Field) bool {
	switch e := err.(type) { //nolint:errorlint
	case openapi3.MultiError:
		for _, sub := range e {
			if !bodyViolations(sub, fields) {
				return false
			}
		}
		return true
	case *openapi3filter.RequestError:
		return e.RequestBody != nil && e.Parameter == nil && schemaViolations(e.Err, fields)
	}
	return false
}

func schemaViolations(err error, fields *[]problem.Field) bool {
	switch e := err.(type) { //nolint:errorlint
	case openapi3.MultiError:
		for _, sub := range e {
			if !schemaViolations(sub, fields) {
				return false
			}
		}
		return true
	case *openapi3.SchemaError:
		var multi openapi3.MultiError
		var inner *openapi3.SchemaError
		switch {
		case errors.As(e.Origin, &multi):
			return schemaViolations(multi, fields)
		case errors.As(e.Origin, &inner):
			return schemaViolations(inner, fields)
		}
		*fields = append(*fields, problem.Field{Field: strings.Join(e.JSONPointer(), "."), Message: e.Reason})
		return true
	}
	return false
}
