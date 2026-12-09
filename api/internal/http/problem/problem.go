package problem

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
)

var ErrNotImplemented = errors.New("opération non implémentée")

type Field struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

type Error struct {
	Status     int
	Detail     string
	Fields     []Field
	RetryAfter int
}

func (e *Error) Error() string { return strconv.Itoa(e.Status) + " " + e.Detail }

func New(status int, detail string) *Error { return &Error{Status: status, Detail: detail} }

func Unprocessable(fields ...Field) *Error {
	return &Error{Status: http.StatusUnprocessableEntity, Detail: "Données invalides", Fields: fields}
}

type body struct {
	Type     string  `json:"type"`
	Title    string  `json:"title"`
	Status   int     `json:"status"`
	Detail   string  `json:"detail,omitempty"`
	Instance string  `json:"instance"`
	Errors   []Field `json:"errors,omitempty"`
}

func Write(w http.ResponseWriter, r *http.Request, e *Error) {
	h := w.Header()
	h.Set("Content-Type", "application/problem+json")
	if e.RetryAfter > 0 {
		h.Set("Retry-After", strconv.Itoa(e.RetryAfter))
	}
	w.WriteHeader(e.Status)
	err := json.NewEncoder(w).Encode(body{
		Type:     "about:blank",
		Title:    http.StatusText(e.Status),
		Status:   e.Status,
		Detail:   e.Detail,
		Instance: r.URL.Path,
		Errors:   e.Fields,
	})
	if err != nil {
		slog.ErrorContext(r.Context(), "écriture de la réponse problem", "error", err)
	}
}

func Handle(w http.ResponseWriter, r *http.Request, err error) {
	var pe *Error
	switch {
	case errors.As(err, &pe):
		Write(w, r, pe)
	case errors.Is(err, ErrNotImplemented):
		Write(w, r, New(http.StatusNotImplemented, "Opération non implémentée"))
	default:
		slog.ErrorContext(r.Context(), "erreur interne", "error", err)
		Write(w, r, New(http.StatusInternalServerError, "Erreur interne"))
	}
}

func BadRequest(w http.ResponseWriter, r *http.Request, _ error) {
	Write(w, r, New(http.StatusBadRequest, "Requête invalide"))
}
