package server

import (
	"net/mail"
	"net/url"

	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
)

func urlField(field string, v *string) *problem.Field {
	if v == nil || *v == "" {
		return nil
	}
	u, err := url.Parse(*v)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" {
		return &problem.Field{Field: field, Message: "URL http(s) absolue attendue"}
	}
	return nil
}

func emailField(field string, v *string) *problem.Field {
	if v == nil || *v == "" {
		return nil
	}
	a, err := mail.ParseAddress(*v)
	if err != nil || a.Name != "" || a.Address != *v {
		return &problem.Field{Field: field, Message: "adresse e-mail invalide"}
	}
	return nil
}

func invalid(checks ...*problem.Field) error {
	var fields []problem.Field
	for _, f := range checks {
		if f != nil {
			fields = append(fields, *f)
		}
	}
	if len(fields) == 0 {
		return nil
	}
	return problem.Unprocessable(fields...)
}
