package main

import (
	"bytes"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
	"github.com/Juyuroto/Work-tracking/api/internal/testdb"
)

var testPool *pgxpool.Pool

func TestMain(m *testing.M) { os.Exit(testdb.Run(m, &testPool)) }

func TestCreateUser(t *testing.T) {
	st := testdb.Reset(t, testPool)
	var stderr bytes.Buffer

	err := createUser(t.Context(), st, []string{"-email", "alain@example.test"}, strings.NewReader("mot-de-passe-long\n"), &stderr)
	if err != nil {
		t.Fatal(err)
	}
	u, err := st.GetUserByEmail(t.Context(), "alain@example.test")
	if err != nil {
		t.Fatal(err)
	}
	if ok, err := auth.VerifyPassword(u.PasswordHash, "mot-de-passe-long"); err != nil || !ok {
		t.Fatalf("hash stocké invalide: ok=%v err=%v", ok, err)
	}
	if strings.Contains(stderr.String(), "mot-de-passe-long") {
		t.Fatal("le mot de passe ne doit jamais être affiché")
	}

	err = createUser(t.Context(), st, []string{"-email", "autre@example.test"}, strings.NewReader("un-autre-mot-de-passe\n"), &stderr)
	if !errors.Is(err, errUserExists) {
		t.Fatalf("second utilisateur: err = %v, want errUserExists", err)
	}
	if n, _ := st.CountUsers(t.Context()); n != 1 {
		t.Fatalf("%d utilisateurs, want 1", n)
	}
}

func TestDatabaseEnforcesSingleUser(t *testing.T) {
	st := testdb.Reset(t, testPool)
	if _, err := st.CreateUser(t.Context(), store.CreateUserParams{Email: "a@example.test", PasswordHash: "x"}); err != nil {
		t.Fatal(err)
	}
	_, err := st.CreateUser(t.Context(), store.CreateUserParams{Email: "b@example.test", PasswordHash: "x"})
	if !store.IsUniqueViolation(err) {
		t.Fatalf("err = %v, want violation d'unicité", err)
	}
}

func TestCreateUserRejectsBadInput(t *testing.T) {
	cases := map[string]struct {
		args  []string
		stdin string
	}{
		"sans email":         {nil, "mot-de-passe-long\n"},
		"email invalide":     {[]string{"-email", "pas-un-email"}, "mot-de-passe-long\n"},
		"nom affiché":        {[]string{"-email", "Alain <alain@example.test>"}, "mot-de-passe-long\n"},
		"mot de passe court": {[]string{"-email", "alain@example.test"}, "court\n"},
		"stdin vide":         {[]string{"-email", "alain@example.test"}, ""},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			st := testdb.Reset(t, testPool)
			if err := createUser(t.Context(), st, c.args, strings.NewReader(c.stdin), &bytes.Buffer{}); err == nil {
				t.Fatal("erreur attendue")
			}
			if n, _ := st.CountUsers(t.Context()); n != 0 {
				t.Fatalf("%d utilisateurs créés", n)
			}
		})
	}
}
