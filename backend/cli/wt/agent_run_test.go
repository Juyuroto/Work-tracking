package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"testing"

	"github.com/Juyuroto/Work-tracking/api/apitest"
)

const (
	fakeOK = `#!/usr/bin/env bash
wt offers add --data '{"url":"https://jobs.example/agent","title":"Dev Go Agent","company_name":"Acme","kind":"stage","source":"wttj","city":"Lyon","score":90}' >/dev/null || exit 3
echo '{"structured_output":{"status":"ok","summary":"1 offre trouvée","added":1,"sources":{"wttj":{"seen":3,"added":1}}}}'
`
	fakeFail   = "#!/usr/bin/env bash\necho 'panne simulée' >&2\nexit 1\n"
	fakeMarked = "#!/usr/bin/env bash\ntouch \"$HOME/claude-called\"\n"
)

type agentEnv struct {
	url, token, dir string
	cookie          *http.Cookie
}

func newAgentEnv(t *testing.T, fakeClaude string) agentEnv {
	t.Helper()
	for _, bin := range []string{"bash", "jq", "curl", "flock"} {
		if _, err := exec.LookPath(bin); err != nil {
			t.Skipf("%s absent", bin)
		}
	}
	e := apitest.New(t)
	dir := t.TempDir()
	build := exec.CommandContext(t.Context(), "go", "build", "-o", filepath.Join(dir, "wt"), "github.com/Juyuroto/Work-tracking/cli/wt") //nolint:gosec
	if out, err := build.CombinedOutput(); err != nil {
		t.Fatalf("build wt: %v\n%s", err, out)
	}
	if err := os.WriteFile(filepath.Join(dir, "claude"), []byte(fakeClaude), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Chmod(filepath.Join(dir, "claude"), 0o700); err != nil { //nolint:gosec
		t.Fatal(err)
	}
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, e.URL+"/api/v1/auth/login",
		strings.NewReader(`{"email":"alain@example.test","password":"mot-de-passe-de-test"}`))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK || len(resp.Cookies()) == 0 {
		t.Fatalf("login: %d", resp.StatusCode)
	}
	return agentEnv{url: e.URL, token: e.Token(agentScopes...), dir: dir, cookie: resp.Cookies()[0]}
}

func (a agentEnv) runs(t *testing.T) []map[string]any {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, a.url+"/api/v1/agent-runs", nil)
	if err != nil {
		t.Fatal(err)
	}
	req.AddCookie(a.cookie)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	var page struct {
		Items []map[string]any `json:"items"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&page); err != nil {
		t.Fatal(err)
	}
	return page.Items
}

func (a agentEnv) run(t *testing.T, webhook string) (int, string) {
	t.Helper()
	return a.script(t, "run.sh", webhook, "manuel")
}

func (a agentEnv) script(t *testing.T, name, webhook string, args ...string) (int, string) {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), "bash", append([]string{filepath.Join("..", "..", "..", "agent", name)}, args...)...) //nolint:gosec
	cmd.Env = []string{"PATH=" + a.dir + string(os.PathListSeparator) + os.Getenv("PATH"), "HOME=" + a.dir, "WT_URL=" + a.url, "WT_TOKEN=" + a.token}
	if webhook != "" {
		cmd.Env = append(cmd.Env, "DISCORD_WEBHOOK_URL="+webhook)
	}
	var out bytes.Buffer
	cmd.Stdout, cmd.Stderr = &out, &out
	err := cmd.Run()
	if err == nil {
		return 0, out.String()
	}
	var ee *exec.ExitError
	if !errors.As(err, &ee) {
		t.Fatal(err)
	}
	return ee.ExitCode(), out.String()
}

type discord struct {
	mu     sync.Mutex
	bodies []map[string]any
	url    string
}

func newDiscord(t *testing.T) *discord {
	t.Helper()
	d := &discord{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		var m map[string]any
		_ = json.Unmarshal(b, &m)
		d.mu.Lock()
		d.bodies = append(d.bodies, m)
		d.mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
	}))
	t.Cleanup(srv.Close)
	d.url = srv.URL + "/webhook"
	return d
}

func (d *discord) got() []map[string]any {
	d.mu.Lock()
	defer d.mu.Unlock()
	return append([]map[string]any(nil), d.bodies...)
}

func TestAgentRunSuccess(t *testing.T) {
	a := newAgentEnv(t, fakeOK)
	d := newDiscord(t)
	code, out := a.run(t, d.url)
	if code != 0 {
		t.Fatalf("code=%d\n%s", code, out)
	}
	runs := a.runs(t)
	if len(runs) != 1 {
		t.Fatalf("runs = %d, attendu 1", len(runs))
	}
	r := runs[0]
	src, _ := r["sources"].(map[string]any)["wttj"].(map[string]any)
	if r["status"] != "ok" || r["kind"] != "manuel" || r["offers_added"] != float64(1) || r["summary"] != "1 offre trouvée" ||
		r["finished_at"] == nil || src["seen"] != float64(3) || src["added"] != float64(1) {
		t.Fatalf("run inattendu: %v", r)
	}
	msgs := d.got()
	if len(msgs) != 1 {
		t.Fatalf("messages discord = %d\n%s", len(msgs), out)
	}
	content, _ := msgs[0]["content"].(string)
	if !strings.Contains(content, "Dev Go Agent") || !strings.Contains(content, "https://jobs.example/agent") {
		t.Fatalf("contenu: %q", content)
	}
	mentions, _ := msgs[0]["allowed_mentions"].(map[string]any)
	if parse, ok := mentions["parse"].([]any); !ok || len(parse) != 0 {
		t.Fatalf("allowed_mentions: %v", msgs[0]["allowed_mentions"])
	}
}

func TestAgentRunFailure(t *testing.T) {
	a := newAgentEnv(t, fakeFail)
	d := newDiscord(t)
	code, out := a.run(t, d.url)
	if code == 0 {
		t.Fatalf("succès inattendu\n%s", out)
	}
	runs := a.runs(t)
	if len(runs) != 1 {
		t.Fatalf("runs = %d, attendu 1", len(runs))
	}
	if msg, _ := runs[0]["error"].(string); runs[0]["status"] != "erreur" || msg == "" || runs[0]["finished_at"] == nil {
		t.Fatalf("run inattendu: %v", runs[0])
	}
	msgs := d.got()
	if len(msgs) != 1 {
		t.Fatalf("messages discord = %d", len(msgs))
	}
	if content, _ := msgs[0]["content"].(string); !strings.Contains(content, "en erreur") {
		t.Fatalf("contenu: %q", content)
	}
}

func TestAgentRunWithoutWebhook(t *testing.T) {
	a := newAgentEnv(t, fakeOK)
	d := newDiscord(t)
	code, out := a.run(t, "")
	if code != 0 {
		t.Fatalf("code=%d\n%s", code, out)
	}
	if n := len(d.got()); n != 0 {
		t.Fatalf("appels discord = %d", n)
	}
	if runs := a.runs(t); len(runs) != 1 || runs[0]["status"] != "ok" {
		t.Fatalf("runs: %v", runs)
	}
}

func (a agentEnv) holdLock(t *testing.T) {
	t.Helper()
	if err := os.MkdirAll(filepath.Join(a.dir, ".cache"), 0o700); err != nil {
		t.Fatal(err)
	}
	f, err := os.OpenFile(filepath.Join(a.dir, ".cache", "stage-hunt.lock"), os.O_CREATE|os.O_RDWR, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = f.Close() })
	if err := syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); err != nil { //nolint:gosec
		t.Fatal(err)
	}
}

func (a agentEnv) api(t *testing.T, method, path string) map[string]any {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), method, a.url+path, nil)
	if err != nil {
		t.Fatal(err)
	}
	req.AddCookie(a.cookie)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	var m map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&m); err != nil {
		t.Fatal(err)
	}
	return m
}

func (a agentEnv) claudeCalled() bool {
	_, err := os.Stat(filepath.Join(a.dir, "claude-called"))
	return err == nil
}

func TestAgentRunLocked(t *testing.T) {
	a := newAgentEnv(t, fakeMarked)
	a.holdLock(t)
	code, out := a.run(t, "")
	if code != 0 || !strings.Contains(out, "passe déjà en cours") {
		t.Fatalf("code=%d\n%s", code, out)
	}
	if runs := a.runs(t); len(runs) != 0 || a.claudeCalled() {
		t.Fatalf("aucune passe attendue: %v", runs)
	}
}

func TestPollWithoutRequest(t *testing.T) {
	a := newAgentEnv(t, fakeMarked)
	code, out := a.script(t, "poll.sh", "")
	if code != 0 {
		t.Fatalf("code=%d\n%s", code, out)
	}
	if runs := a.runs(t); len(runs) != 0 || a.claudeCalled() {
		t.Fatalf("aucune passe attendue: %v", runs)
	}
}

func TestPollRunsManualPass(t *testing.T) {
	a := newAgentEnv(t, fakeOK)
	if r := a.api(t, http.MethodPost, "/api/v1/runs/requests"); r["id"] == nil {
		t.Fatalf("demande: %v", r)
	}
	code, out := a.script(t, "poll.sh", "")
	if code != 0 {
		t.Fatalf("code=%d\n%s", code, out)
	}
	runs := a.runs(t)
	if len(runs) != 1 || runs[0]["kind"] != "manuel" || runs[0]["status"] != "ok" {
		t.Fatalf("runs: %v", runs)
	}
	if r := a.api(t, http.MethodGet, "/api/v1/runs/requests/latest"); r["claimed_at"] == nil {
		t.Fatalf("demande non prise en charge: %v", r)
	}
	if code, out := a.script(t, "poll.sh", ""); code != 0 || len(a.runs(t)) != 1 {
		t.Fatalf("second poll: code=%d runs=%d\n%s", code, len(a.runs(t)), out)
	}
}

func TestPollLockedKeepsRequestPending(t *testing.T) {
	a := newAgentEnv(t, fakeMarked)
	a.api(t, http.MethodPost, "/api/v1/runs/requests")
	a.holdLock(t)
	code, out := a.script(t, "poll.sh", "")
	if code != 0 {
		t.Fatalf("code=%d\n%s", code, out)
	}
	if r := a.api(t, http.MethodGet, "/api/v1/runs/requests/latest"); r["claimed_at"] != nil {
		t.Fatalf("la demande doit rester en attente: %v", r)
	}
	if runs := a.runs(t); len(runs) != 0 || a.claudeCalled() {
		t.Fatalf("aucune passe attendue: %v", runs)
	}
}
