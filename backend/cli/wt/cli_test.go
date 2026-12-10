package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	_ "time/tzdata"

	"github.com/Juyuroto/Work-tracking/api/apitest"
)

var agentScopes = []string{"offers:read", "offers:write", "profile:read", "runs:write", "applications:read"}

func TestMain(m *testing.M) { os.Exit(apitest.Main(m)) }

type result struct {
	t      *testing.T
	code   int
	stdout string
	stderr string
}

func (r result) out() map[string]any {
	r.t.Helper()
	return decode(r.t, r.stdout)
}

func (r result) fail() map[string]any {
	r.t.Helper()
	if r.code == 0 || r.stdout != "" {
		r.t.Fatalf("succès inattendu: code=%d stdout=%q", r.code, r.stdout)
	}
	return decode(r.t, r.stderr)
}

func decode(t *testing.T, s string) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal([]byte(s), &m); err != nil {
		t.Fatalf("JSON invalide %q: %v", s, err)
	}
	return m
}

type cli struct {
	t     *testing.T
	url   string
	token string
	stdin string
}

func (c cli) wt(args ...string) result {
	c.t.Helper()
	var out, errb bytes.Buffer
	env := map[string]string{"WT_URL": c.url, "WT_TOKEN": c.token}
	code := run(c.t.Context(), args, func(k string) string { return env[k] }, strings.NewReader(c.stdin), &out, &errb)
	return result{c.t, code, out.String(), errb.String()}
}

func (c cli) ok(args ...string) map[string]any {
	c.t.Helper()
	r := c.wt(args...)
	if r.code != 0 || r.stderr != "" {
		c.t.Fatalf("wt %v: code=%d stderr=%s", args, r.code, r.stderr)
	}
	return r.out()
}

func newCLI(t *testing.T, scopes ...string) cli {
	t.Helper()
	e := apitest.New(t)
	return cli{t: t, url: e.URL, token: e.Token(scopes...)}
}

func offerJSON(url, title string, score int) string {
	b, _ := json.Marshal(map[string]any{
		"url": url, "title": title, "company_name": "Acme", "kind": "stage",
		"source": "test", "city": "Lyon", "score": score,
	})
	return string(b)
}

func writeFile(t *testing.T, content string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "offer.json")
	if err := os.WriteFile(p, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestProfileGet(t *testing.T) {
	c := newCLI(t, agentScopes...)
	p := c.ok("profile", "get")
	if _, ok := p["score_min_notification"]; !ok {
		t.Fatalf("profil inattendu: %v", p)
	}
}

func TestOffersAddTwiceOneRow(t *testing.T) {
	c := newCLI(t, agentScopes...)
	file := writeFile(t, offerJSON("https://jobs.example/a", "Dev Go", 70))
	first := c.ok("offers", "add", "--json", file)
	if first["created"] != true {
		t.Fatalf("premier add: %v", first)
	}
	second := c.ok("offers", "add", "--json", file)
	if second["created"] != false {
		t.Fatalf("second add: %v", second)
	}
	id := first["offer"].(map[string]any)["id"]
	if second["offer"].(map[string]any)["id"] != id {
		t.Fatal("ids différents")
	}
	page := c.ok("offers", "list")
	if n := len(page["items"].([]any)); n != 1 {
		t.Fatalf("lignes = %d, attendu 1", n)
	}
}

func TestOffersAddFromStdinAndExists(t *testing.T) {
	c := newCLI(t, agentScopes...)
	u := "https://jobs.example/b?utm_source=x"
	if got := c.ok("offers", "exists", "--url", u); got["exists"] != false {
		t.Fatalf("avant: %v", got)
	}
	c.stdin = offerJSON(u, "Dev Rust", 50)
	if got := c.ok("offers", "add", "--json", "-"); got["created"] != true {
		t.Fatalf("add stdin: %v", got)
	}
	got := c.ok("offers", "exists", "--url", u)
	if got["exists"] != true || got["offer"] == nil {
		t.Fatalf("après: %v", got)
	}
}

func TestOffersListFilters(t *testing.T) {
	c := newCLI(t, agentScopes...)
	for i, score := range []int{90, 60, 30} {
		n := strconv.Itoa(i)
		c.stdin = offerJSON("https://jobs.example/l"+n, "Poste "+n, score)
		c.ok("offers", "add", "--json", "-")
	}
	if n := len(c.ok("offers", "list", "--min-score", "50")["items"].([]any)); n != 2 {
		t.Fatalf("min-score: %d", n)
	}
	if n := len(c.ok("offers", "list", "--status", "nouvelle", "--kind", "stage", "--q", "Poste 1")["items"].([]any)); n != 1 {
		t.Fatalf("filtres: %d", n)
	}
	if n := len(c.ok("offers", "list", "--kind", "alternance")["items"].([]any)); n != 0 {
		t.Fatalf("kind alternance: %d", n)
	}
	recent := c.ok("offers", "list", "--sort", "recent", "--limit", "2")
	if len(recent["items"].([]any)) != 2 || recent["next_cursor"] == nil {
		t.Fatalf("recent: %v", recent)
	}
	next := c.ok("offers", "list", "--sort", "recent", "--limit", "2", "--cursor", recent["next_cursor"].(string))
	if len(next["items"].([]any)) != 1 || next["next_cursor"] != nil {
		t.Fatalf("page 2: %v", next)
	}
}

func TestRunsStartFinish(t *testing.T) {
	c := newCLI(t, agentScopes...)
	start := c.ok("runs", "start", "--kind", "matin")
	id := strconv.Itoa(int(start["id"].(float64)))
	done := c.ok("runs", "finish", "--id", id, "--status", "ok", "--summary", "RAS",
		"--sources", `{"wttj":{"added":2,"seen":10}}`, "--added", "2")
	if done["status"] != "ok" || done["offers_added"] != float64(2) {
		t.Fatalf("run fini: %v", done)
	}
	f := c.wt("runs", "finish", "--id", id, "--status", "erreur", "--error", "boom").fail()
	if f["status"] != float64(409) || f["problem"] == nil || f["error"] == "" {
		t.Fatalf("double finish: %v", f)
	}
}

func TestOffersExpire(t *testing.T) {
	c := newCLI(t, agentScopes...)
	c.stdin = offerJSON("https://jobs.example/e", "Vieille offre", 40)
	added := c.ok("offers", "add", "--json", "-")
	id := strconv.Itoa(int(added["offer"].(map[string]any)["id"].(float64)))
	if got := c.ok("offers", "expire", "--id", id); got["status"] != "expiree" {
		t.Fatalf("expire: %v", got)
	}
	f := c.wt("offers", "expire", "--id", id).fail()
	if f["status"] != float64(409) {
		t.Fatalf("second expire: %v", f)
	}
	if f := c.wt("offers", "expire", "--id", "99999").fail(); f["status"] != float64(404) {
		t.Fatalf("inconnue: %v", f)
	}
}

func TestForbiddenWithoutScope(t *testing.T) {
	c := newCLI(t, "offers:read")
	c.stdin = offerJSON("https://jobs.example/f", "Interdit", 10)
	f := c.wt("offers", "add", "--json", "-").fail()
	problem, _ := f["problem"].(map[string]any)
	if f["status"] != float64(403) || problem["status"] != float64(403) {
		t.Fatalf("403 attendu: %v", f)
	}
	if strings.Contains(c.wt("offers", "add", "--json", "-").stderr, c.token) {
		t.Fatal("jeton présent dans la sortie")
	}
}

func TestValidationError(t *testing.T) {
	c := newCLI(t, agentScopes...)
	c.stdin = `{"url":"https://jobs.example/v"}`
	f := c.wt("offers", "add", "--json", "-").fail()
	if f["status"] != float64(422) || f["problem"] == nil {
		t.Fatalf("422 attendu: %v", f)
	}
}

func TestInputErrors(t *testing.T) {
	c := newCLI(t, agentScopes...)
	c.stdin = "pas du json"
	if f := c.wt("offers", "add", "--json", "-").fail(); f["status"] != float64(0) {
		t.Fatalf("json invalide: %v", f)
	}
	if f := c.wt("offers", "add", "--json", filepath.Join(t.TempDir(), "absent.json")).fail(); f["status"] != float64(0) {
		t.Fatalf("fichier absent: %v", f)
	}
}

func TestOffersAddData(t *testing.T) {
	c := newCLI(t, agentScopes...)
	got := c.ok("offers", "add", "--data", offerJSON("https://jobs.example/d", "Dev Data", 60))
	if got["created"] != true {
		t.Fatalf("add data: %v", got)
	}
	if n := len(c.ok("offers", "list")["items"].([]any)); n != 1 {
		t.Fatalf("lignes = %d, attendu 1", n)
	}
}

func TestOffersAddDataInvalid(t *testing.T) {
	c := newCLI(t, agentScopes...)
	if f := c.wt("offers", "add", "--data", "pas du json").fail(); f["status"] != float64(0) {
		t.Fatalf("data invalide: %v", f)
	}
	big := `"` + strings.Repeat("a", maxInput) + `"`
	if f := c.wt("offers", "add", "--data", big).fail(); f["status"] != float64(0) {
		t.Fatalf("data trop gros: %v", f)
	}
	if n := len(c.ok("offers", "list")["items"].([]any)); n != 0 {
		t.Fatalf("requête envoyée: %d lignes", n)
	}
}

func TestUnreachableServer(t *testing.T) {
	c := newCLI(t, agentScopes...)
	c.url = "http://127.0.0.1:1"
	r := c.wt("profile", "get")
	f := r.fail()
	if r.code != 1 || f["status"] != float64(0) || strings.Contains(r.stderr, c.token) {
		t.Fatalf("réseau: %d %v", r.code, f)
	}
}

func TestMissingEnv(t *testing.T) {
	for _, env := range []map[string]string{{}, {"WT_URL": "http://x"}, {"WT_TOKEN": "t"}, {"WT_URL": "pas une url", "WT_TOKEN": "t"}} {
		var out, errb bytes.Buffer
		code := run(t.Context(), []string{"profile", "get"}, func(k string) string { return env[k] }, strings.NewReader(""), &out, &errb)
		if code != 2 || out.Len() != 0 {
			t.Fatalf("env %v: code=%d", env, code)
		}
		f := decode(t, errb.String())
		if f["error"] == "" || f["status"] != float64(0) {
			t.Fatalf("env %v: %v", env, f)
		}
	}
}

func TestSyntaxErrors(t *testing.T) {
	c := cli{t: t, url: "http://127.0.0.1:1", token: "t"}
	cases := [][]string{
		nil,
		{"profile"},
		{"inconnu", "cmd"},
		{"profile", "get", "extra"},
		{"offers", "exists"},
		{"offers", "add"},
		{"offers", "add", "--data", "{}", "--json", "-"},
		{"offers", "list", "--min-score", "abc"},
		{"offers", "list", "--bogus"},
		{"offers", "expire"},
		{"runs", "start"},
		{"runs", "finish", "--id", "1"},
		{"runs", "finish", "--id", "1", "--status", "ok", "--sources", "{pas json"},
	}
	for _, args := range cases {
		r := c.wt(args...)
		f := r.fail()
		if r.code != 2 || f["status"] != float64(0) || !strings.Contains(f["error"].(string), "wt help") {
			t.Fatalf("%v: code=%d %v", args, r.code, f)
		}
	}
}

func TestHelp(t *testing.T) {
	var out, errb bytes.Buffer
	for _, args := range [][]string{{"help"}, {"--help"}} {
		out.Reset()
		code := run(t.Context(), args, func(string) string { return "" }, strings.NewReader(""), &out, &errb)
		if code != 0 || !strings.Contains(out.String(), "wt offers add") || errb.Len() != 0 {
			t.Fatalf("%v: code=%d", args, code)
		}
	}
}

func TestURLWithQueryAndFragment(t *testing.T) {
	c := newCLI(t, agentScopes...)
	u := "https://site.example/offre?a=1&b=2#frag"
	c.stdin = offerJSON(u, "Dev", 50)
	c.ok("offers", "add", "--json", "-")
	for _, v := range []string{u, "https://site.example/offre?a=1&b=2"} {
		if got := c.ok("offers", "exists", "--url", v); got["exists"] != true {
			t.Fatalf("%s: %v", v, got)
		}
	}
}

func TestInvalidID(t *testing.T) {
	c := cli{t: t, url: "http://127.0.0.1:1", token: "t"}
	for _, args := range [][]string{
		{"offers", "expire", "--id", "0"},
		{"offers", "expire", "--id", "-3"},
		{"runs", "finish", "--id", "0", "--status", "ok"},
	} {
		if r := c.wt(args...); r.code != 2 {
			t.Fatalf("%v: code=%d", args, r.code)
		}
	}
}

func TestPlainHTTPRefused(t *testing.T) {
	for _, u := range []string{"http://wt.example", "http://192.168.1.10:8080"} {
		c := cli{t: t, url: u, token: "t"}
		r := c.wt("profile", "get")
		if r.code != 2 || !strings.Contains(r.fail()["error"].(string), "https") {
			t.Fatalf("%s: code=%d %s", u, r.code, r.stderr)
		}
	}
	for _, u := range []string{"http://localhost:1", "http://[::1]:1", "http://127.0.0.2:1"} {
		c := cli{t: t, url: u, token: "t"}
		if r := c.wt("profile", "get"); r.code != 1 {
			t.Fatalf("%s: code=%d %s", u, r.code, r.stderr)
		}
	}
}

func TestOversizedResponse(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"x":"` + strings.Repeat("a", maxBody) + `"}`))
	}))
	t.Cleanup(srv.Close)
	r := cli{t: t, url: srv.URL, token: "t"}.wt("profile", "get")
	if f := r.fail(); r.code != 1 || f["error"] != "réponse trop volumineuse" {
		t.Fatalf("code=%d %v", r.code, f)
	}
}

func TestSourcesList(t *testing.T) {
	c := newCLI(t, agentScopes...)
	all := c.ok("sources", "list")
	if n := len(all["items"].([]any)); n != 6 {
		t.Fatalf("sources = %d, attendu 6", n)
	}
	first := all["items"].([]any)[0].(map[string]any)
	if first["slug"] != "labonnealternance" {
		t.Fatalf("première source: %v", first)
	}
	c.ok("sources", "list", "--enabled")
	if r := c.wt("sources", "list", "--inconnu"); r.code != 2 {
		t.Fatalf("code=%d", r.code)
	}
	if r := newCLI(t, "offers:read").wt("sources", "list"); r.fail()["status"] != float64(http.StatusForbidden) {
		t.Fatalf("scope manquant: %v", r.stderr)
	}
}

func TestRunsClaimRequest(t *testing.T) {
	c := newCLI(t, agentScopes...)
	if got := c.ok("runs", "claim-request"); got["claimed"] != false {
		t.Fatalf("sans demande: %v", got)
	}
	if r := newCLI(t, "profile:read").wt("runs", "claim-request"); r.fail()["status"] != float64(http.StatusForbidden) {
		t.Fatalf("scope manquant: %v", r.stderr)
	}
}
