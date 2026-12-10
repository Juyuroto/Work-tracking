package main

import (
	"context"
	"errors"
	"fmt"
	"net/mail"
	"regexp"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

const agentTokenName = "agent"

var (
	agentScopes   = []string{"offers:read", "offers:write", "profile:read", "runs:write"}
	agentTokenRe  = regexp.MustCompile(`^` + auth.APITokenPrefix + `[A-Za-z0-9_-]{32,128}$`)
	errAdminEmail = errors.New("ADMIN_EMAIL et ADMIN_PASSWORD doivent être définis ensemble")
)

type bootstrapEnv struct {
	adminEmail    string
	adminPassword string
	agentToken    string
}

func bootstrap(ctx context.Context, st *store.Store, env bootstrapEnv) error {
	if (env.adminEmail == "") != (env.adminPassword == "") {
		return errAdminEmail
	}
	if env.agentToken != "" && env.adminEmail == "" {
		return errors.New("AGENT_TOKEN exige ADMIN_EMAIL et ADMIN_PASSWORD")
	}
	if env.adminEmail == "" {
		return nil
	}
	if err := ensureAdmin(ctx, st, env.adminEmail, env.adminPassword); err != nil {
		return err
	}
	if env.agentToken == "" {
		return nil
	}
	return ensureAgentToken(ctx, st, env.agentToken)
}

func ensureAdmin(ctx context.Context, st *store.Store, email, password string) error {
	addr, err := mail.ParseAddress(email)
	if err != nil || addr.Address != email {
		return errors.New("ADMIN_EMAIL doit être une adresse e-mail valide")
	}
	n, err := st.CountUsers(ctx)
	if err != nil {
		return fmt.Errorf("comptage des utilisateurs: %w", err)
	}
	if n == 0 {
		hash, err := auth.HashPassword(password)
		if err != nil {
			return fmt.Errorf("ADMIN_PASSWORD: %w (minimum %d caractères)", err, auth.MinPasswordLength)
		}
		if _, err := st.CreateUser(ctx, store.CreateUserParams{Email: email, PasswordHash: hash}); err != nil {
			return fmt.Errorf("création de l'administrateur: %w", err)
		}
		return nil
	}
	u, err := st.GetUserByEmail(ctx, email)
	if errors.Is(err, store.ErrNotFound) {
		return fmt.Errorf("%w : ADMIN_EMAIL ne correspond pas au compte existant", errUserExists)
	}
	if err != nil {
		return fmt.Errorf("recherche de l'administrateur: %w", err)
	}
	if ok, err := auth.VerifyPassword(u.PasswordHash, password); err == nil && ok {
		return nil
	}
	hash, err := auth.HashPassword(password)
	if err != nil {
		return fmt.Errorf("ADMIN_PASSWORD: %w (minimum %d caractères)", err, auth.MinPasswordLength)
	}
	if err := st.ResetUserPassword(ctx, u.ID, hash); err != nil {
		return err
	}
	return nil
}

func ensureAgentToken(ctx context.Context, st *store.Store, token string) error {
	if !agentTokenRe.MatchString(token) {
		return fmt.Errorf("AGENT_TOKEN invalide : attendu %q suivi de 32 à 128 caractères [A-Za-z0-9_-]", auth.APITokenPrefix)
	}
	return st.ReplaceNamedAPIToken(ctx, agentTokenName, auth.HashToken(token), agentScopes)
}
