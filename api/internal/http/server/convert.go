package server

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

func castPtr[To, From ~string](p *From) *To {
	if p == nil {
		return nil
	}
	v := To(*p)
	return &v
}

func toTime(d *openapi_types.Date) *time.Time {
	if d == nil {
		return nil
	}
	t := d.Time
	return &t
}

func toDate(t *time.Time) *openapi_types.Date {
	if t == nil {
		return nil
	}
	return &openapi_types.Date{Time: *t}
}

func toInt32(p *int) *int32 {
	if p == nil {
		return nil
	}
	var v int32
	switch {
	case *p > math.MaxInt32:
		v = math.MaxInt32
	case *p < math.MinInt32:
		v = math.MinInt32
	default:
		v = int32(*p)
	}
	return &v
}

func toInt(p *int32) *int {
	if p == nil {
		return nil
	}
	v := int(*p)
	return &v
}

func fail(err error, noun, op string, fkFields ...string) error {
	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, store.ErrNotFound):
		return problem.New(http.StatusNotFound, noun+" introuvable")
	case errors.Is(err, store.ErrInvalidURL):
		return problem.Unprocessable(problem.Field{Field: "url", Message: "URL http(s) invalide"})
	case errors.Is(err, store.ErrConflict):
		return problem.New(http.StatusConflict, "Opération impossible dans l'état actuel")
	case store.IsUniqueViolation(err):
		return problem.New(http.StatusConflict, noun+" existe déjà")
	case store.IsForeignKeyViolation(err) && errors.As(err, &pgErr):
		for _, f := range fkFields {
			if strings.Contains(pgErr.ConstraintName, "_"+f+"_") {
				return problem.Unprocessable(problem.Field{Field: f, Message: "référence inexistante"})
			}
		}
	}
	return fmt.Errorf("%s: %w", op, err)
}
