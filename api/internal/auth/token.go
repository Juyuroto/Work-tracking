package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
)

const (
	APITokenPrefix = "wt_"

	secretBytes = 32
)

func NewSessionToken() (secret string, hash []byte) {
	return newSecret("")
}

func NewAPIToken() (secret string, hash []byte) {
	return newSecret(APITokenPrefix)
}

func HashToken(secret string) []byte {
	sum := sha256.Sum256([]byte(secret))
	return sum[:]
}

func newSecret(prefix string) (string, []byte) {
	raw := make([]byte, secretBytes)
	rand.Read(raw)
	secret := prefix + base64.RawURLEncoding.EncodeToString(raw)
	return secret, HashToken(secret)
}
