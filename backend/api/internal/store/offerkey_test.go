package store

import "testing"

func TestNormalizeURL(t *testing.T) {
	tests := []struct{ in, want string }{
		{"https://Example.com/jobs/1?utm_source=x&b=2&a=1&gclid=z&fbclid=q#frag", "https://example.com/jobs/1?a=1&b=2"},
		{"HTTP://example.com:80/a/", "http://example.com/a"},
		{"https://example.com:8443/a?UTM_Campaign=1", "https://example.com:8443/a"},
		{"https://user:pw@example.com", "https://example.com"},
		{"  https://example.com/x?id=7&mc_cid=1  ", "https://example.com/x?id=7"},
	}
	for _, tt := range tests {
		got, err := NormalizeURL(tt.in)
		if err != nil || got != tt.want {
			t.Errorf("NormalizeURL(%q) = %q, %v ; attendu %q", tt.in, got, err, tt.want)
		}
	}
	for _, bad := range []string{"", "ftp://example.com/x", "/relative", "https://", "javascript:alert(1)"} {
		if _, err := NormalizeURL(bad); err == nil {
			t.Errorf("NormalizeURL(%q) devrait échouer", bad)
		}
	}
}

func TestFingerprint(t *testing.T) {
	a := Fingerprint("ACME  SA", "Stage Réseau", ptr("Bordeaux"))
	if b := Fingerprint(" acme sa", "stage réseau ", ptr("bordeaux")); a != b {
		t.Errorf("casse et espaces doivent être ignorés : %s != %s", a, b)
	}
	if Fingerprint("acme", "x", nil) == Fingerprint("acme", "x", ptr("Paris")) {
		t.Error("la ville doit compter")
	}
	if Fingerprint("a", "bc", nil) == Fingerprint("ab", "c", nil) {
		t.Error("les champs doivent être séparés")
	}
}
