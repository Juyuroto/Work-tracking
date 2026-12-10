package auth

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"strings"
	"testing"
)

func TestNewSessionToken(t *testing.T) {
	secret, hash := NewSessionToken()
	raw, err := base64.RawURLEncoding.DecodeString(secret)
	if err != nil || len(raw) != 32 {
		t.Fatalf("secret = %q: %d octets, err %v, want 32 octets base64url", secret, len(raw), err)
	}
	sum := sha256.Sum256([]byte(secret))
	if !bytes.Equal(hash, sum[:]) || !bytes.Equal(hash, HashToken(secret)) {
		t.Fatal("le hash n'est pas le SHA-256 du secret")
	}
	other, _ := NewSessionToken()
	if other == secret {
		t.Fatal("deux jetons identiques")
	}
}

func TestNewAPIToken(t *testing.T) {
	secret, hash := NewAPIToken()
	rest, ok := strings.CutPrefix(secret, "wt_")
	if !ok {
		t.Fatalf("préfixe manquant: %q", secret)
	}
	raw, err := base64.RawURLEncoding.DecodeString(rest)
	if err != nil || len(raw) != 32 {
		t.Fatalf("%d octets, err %v, want 32 octets base64url", len(raw), err)
	}
	if !bytes.Equal(hash, HashToken(secret)) {
		t.Fatal("le hash n'est pas celui du secret complet (préfixe compris)")
	}
	other, _ := NewAPIToken()
	if other == secret {
		t.Fatal("deux jetons identiques")
	}
}
