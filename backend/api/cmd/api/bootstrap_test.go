package main

import (
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
	"github.com/Juyuroto/Work-tracking/api/internal/testdb"
)

const testAgentToken = "wt_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func TestBootstrapCreatesAdminAndToken(t *testing.T) {
	st := testdb.Reset(t, testPool)
	env := bootstrapEnv{adminEmail: "alain@example.test", adminPassword: "mot-de-passe-long", agentToken: testAgentToken} //nolint:gosec // identifiants de test
	for range 2 {
		if err := bootstrap(t.Context(), st, env); err != nil {
			t.Fatal(err)
		}
	}
	if n, _ := st.CountUsers(t.Context()); n != 1 {
		t.Fatalf("%d utilisateurs, want 1", n)
	}
	u, err := st.GetUserByEmail(t.Context(), env.adminEmail)
	if err != nil {
		t.Fatal(err)
	}
	if ok, err := auth.VerifyPassword(u.PasswordHash, env.adminPassword); err != nil || !ok {
		t.Fatalf("hash invalide: ok=%v err=%v", ok, err)
	}
	tokens, err := st.ListAPITokens(t.Context(), store.ListAPITokensParams{Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	if len(tokens) != 1 || tokens[0].Name != "agent" || !slices.Equal(tokens[0].Scopes, agentScopes) {
		t.Fatalf("jetons = %+v", tokens)
	}
	got, err := st.GetAPITokenByHash(t.Context(), auth.HashToken(testAgentToken))
	if err != nil || got.ID != tokens[0].ID {
		t.Fatalf("jeton introuvable par hash: %v", err)
	}
}

func TestBootstrapResetsPassword(t *testing.T) {
	st := testdb.Reset(t, testPool)
	env := bootstrapEnv{adminEmail: "alain@example.test", adminPassword: "mot-de-passe-long"} //nolint:gosec // identifiants de test
	if err := bootstrap(t.Context(), st, env); err != nil {
		t.Fatal(err)
	}
	u0, _ := st.GetUserByEmail(t.Context(), env.adminEmail)
	_, sessionHash := auth.NewSessionToken()
	if _, err := st.CreateSession(t.Context(), store.CreateSessionParams{UserID: u0.ID, TokenHash: sessionHash, ExpiresAt: time.Now().Add(time.Hour)}); err != nil {
		t.Fatal(err)
	}
	env.adminPassword = "nouveau-mot-de-passe"
	if err := bootstrap(t.Context(), st, env); err != nil {
		t.Fatal(err)
	}
	u, _ := st.GetUserByEmail(t.Context(), env.adminEmail)
	if ok, _ := auth.VerifyPassword(u.PasswordHash, "nouveau-mot-de-passe"); !ok {
		t.Fatal("mot de passe non réinitialisé")
	}
	if _, err := st.GetSessionByHash(t.Context(), sessionHash); err == nil {
		t.Fatal("ancienne session encore valide")
	}
}

func TestBootstrapReplacesAgentToken(t *testing.T) {
	st := testdb.Reset(t, testPool)
	env := bootstrapEnv{adminEmail: "alain@example.test", adminPassword: "mot-de-passe-long", agentToken: testAgentToken} //nolint:gosec // identifiants de test
	if err := bootstrap(t.Context(), st, env); err != nil {
		t.Fatal(err)
	}
	env.agentToken = "wt_" + strings.Repeat("z", 43)
	if err := bootstrap(t.Context(), st, env); err != nil {
		t.Fatal(err)
	}
	tokens, _ := st.ListAPITokens(t.Context(), store.ListAPITokensParams{Limit: 10})
	if len(tokens) != 1 {
		t.Fatalf("%d jetons, want 1", len(tokens))
	}
	if _, err := st.GetAPITokenByHash(t.Context(), auth.HashToken(testAgentToken)); err == nil {
		t.Fatal("ancien jeton encore valide")
	}
	if _, err := st.GetAPITokenByHash(t.Context(), auth.HashToken(env.agentToken)); err != nil {
		t.Fatal(err)
	}
}

func TestBootstrapRefusals(t *testing.T) {
	cases := map[string]bootstrapEnv{
		"email seul":         {adminEmail: "alain@example.test"},
		"mot de passe seul":  {adminPassword: "mot-de-passe-long"}, //nolint:gosec // identifiants de test
		"jeton sans compte":  {agentToken: testAgentToken},
		"jeton mal formé":    {adminEmail: "alain@example.test", adminPassword: "mot-de-passe-long", agentToken: "wt_court"},              //nolint:gosec // identifiants de test
		"jeton sans préfixe": {adminEmail: "alain@example.test", adminPassword: "mot-de-passe-long", agentToken: strings.Repeat("a", 64)}, //nolint:gosec // identifiants de test
		"mot de passe court": {adminEmail: "alain@example.test", adminPassword: "court"},                                                  //nolint:gosec // identifiants de test
		"email invalide":     {adminEmail: "pas-un-email", adminPassword: "mot-de-passe-long"},                                            //nolint:gosec // identifiants de test
	}
	for name, env := range cases {
		t.Run(name, func(t *testing.T) {
			st := testdb.Reset(t, testPool)
			if err := bootstrap(t.Context(), st, env); err == nil {
				t.Fatal("erreur attendue")
			}
		})
	}
}

func TestBootstrapRefusesOtherAccount(t *testing.T) {
	st := testdb.Reset(t, testPool)
	if err := bootstrap(t.Context(), st, bootstrapEnv{adminEmail: "a@example.test", adminPassword: "mot-de-passe-long"}); err != nil { //nolint:gosec // identifiants de test
		t.Fatal(err)
	}
	err := bootstrap(t.Context(), st, bootstrapEnv{adminEmail: "b@example.test", adminPassword: "mot-de-passe-long"}) //nolint:gosec // identifiants de test
	if !errors.Is(err, errUserExists) {
		t.Fatalf("err = %v, want errUserExists", err)
	}
}

func TestBootstrapKeepsRevokedAgentToken(t *testing.T) {
	st := testdb.Reset(t, testPool)
	env := bootstrapEnv{adminEmail: "alain@example.test", adminPassword: "mot-de-passe-long", agentToken: testAgentToken} //nolint:gosec // identifiants de test
	if err := bootstrap(t.Context(), st, env); err != nil {
		t.Fatal(err)
	}
	tokens, _ := st.ListAPITokens(t.Context(), store.ListAPITokensParams{Limit: 10})
	if _, err := st.RevokeAPIToken(t.Context(), tokens[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := bootstrap(t.Context(), st, env); err != nil {
		t.Fatal(err)
	}
	if _, err := st.GetAPITokenByHash(t.Context(), auth.HashToken(testAgentToken)); err == nil {
		t.Fatal("jeton révoqué réactivé")
	}
}
