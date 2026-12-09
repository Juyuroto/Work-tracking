package auth

import (
	"context"
	"slices"
)

type Principal struct {
	UserID      int64
	Email       string
	SessionHash []byte
	TokenID     int64
	Scopes      []string
}

func (p Principal) IsSession() bool { return p.SessionHash != nil }

func (p Principal) HasScopes(required []string) bool {
	for _, s := range required {
		if !slices.Contains(p.Scopes, s) {
			return false
		}
	}
	return true
}

type principalKey struct{}

func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return context.WithValue(ctx, principalKey{}, p)
}

func FromContext(ctx context.Context) (Principal, bool) {
	p, ok := ctx.Value(principalKey{}).(Principal)
	return p, ok
}
