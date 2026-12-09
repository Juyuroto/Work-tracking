package auth

import (
	"errors"
	"strings"
	"testing"
)

func TestHashAndVerify(t *testing.T) {
	hash, err := HashPassword("correct horse battery")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(hash, "$argon2id$v=19$m=65536,t=3,p=4$") {
		t.Fatalf("format PHC inattendu: %s", hash)
	}
	if strings.Count(hash, "$") != 5 {
		t.Fatalf("format PHC inattendu: %s", hash)
	}
	ok, err := VerifyPassword(hash, "correct horse battery")
	if err != nil || !ok {
		t.Fatalf("bon mot de passe: ok=%v err=%v", ok, err)
	}
	ok, err = VerifyPassword(hash, "correct horse batterz")
	if err != nil || ok {
		t.Fatalf("mauvais mot de passe: ok=%v err=%v", ok, err)
	}
	other, err := HashPassword("correct horse battery")
	if err != nil {
		t.Fatal(err)
	}
	if other == hash {
		t.Fatal("deux hash du même mot de passe identiques : sel non aléatoire")
	}
}

func TestHashPasswordTooShort(t *testing.T) {
	for _, pw := range []string{"", "court", "quatorze-chars"} {
		if _, err := HashPassword(pw); !errors.Is(err, ErrPasswordTooShort) {
			t.Errorf("%q: err = %v, want ErrPasswordTooShort", pw, err)
		}
	}
	if _, err := HashPassword("quinze-chars-ok"); err != nil {
		t.Errorf("15 caractères refusés: %v", err)
	}
}

func TestVerifyPasswordInvalidFormat(t *testing.T) {
	valid, err := HashPassword("correct horse battery")
	if err != nil {
		t.Fatal(err)
	}
	parts := strings.Split(valid, "$")
	cases := map[string]string{
		"vide":                  "",
		"texte":                 "pas un hash",
		"argon2i":               strings.Replace(valid, "argon2id", "argon2i", 1),
		"version":               strings.Replace(valid, "v=19", "v=16", 1),
		"paramètres":            strings.Replace(valid, "m=65536,t=3,p=4", "m=x", 1),
		"mémoire nulle":         strings.Replace(valid, "m=65536", "m=0", 1),
		"mémoire excessive":     strings.Replace(valid, "m=65536", "m=262145", 1),
		"itérations excessives": strings.Replace(valid, "t=3", "t=11", 1),
		"parallélisme excessif": strings.Replace(valid, "p=4", "p=17", 1),
		"sel trop court":        strings.Join([]string{"", parts[1], parts[2], parts[3], "AAAA", parts[5]}, "$"),
		"sel base64":            strings.Join([]string{"", parts[1], parts[2], parts[3], "!!!", parts[5]}, "$"),
		"hash court":            strings.Join([]string{"", parts[1], parts[2], parts[3], parts[4], "AAAA"}, "$"),
		"champ manquant":        strings.Join(parts[:5], "$"),
	}
	for name, h := range cases {
		t.Run(name, func(t *testing.T) {
			ok, err := VerifyPassword(h, "correct horse battery")
			if ok || !errors.Is(err, ErrInvalidHash) {
				t.Fatalf("ok=%v err=%v, want ErrInvalidHash", ok, err)
			}
		})
	}
}
