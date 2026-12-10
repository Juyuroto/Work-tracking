package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/Juyuroto/Work-tracking/cli/wt/internal/client"
)

const (
	httpTimeout = 30 * time.Second
	maxBody     = 4 << 20
	maxInput    = 1 << 20
	jsonType    = "application/json"
)

const usage = `wt : client de l'API Work-tracking (sortie JSON)

Environnement : WT_URL (origine, sans /api/v1), WT_TOKEN (jeton Bearer)

  wt help
  wt profile get
  wt offers exists --url <url>
  wt offers add --json <fichier|-> | --data '<json>'
  wt offers list [--status s] [--kind k] [--min-score n] [--q texte] [--sort score|recent] [--limit n] [--cursor c]
  wt offers expire --id <id>
  wt runs start --kind matin|midi|soir|manuel
  wt runs finish --id <id> --status ok|partiel|erreur [--summary t] [--sources <json>] [--added n] [--error t]
  wt runs claim-request
  wt sources list [--enabled]
`

type usageError struct{ msg string }

func (e usageError) Error() string { return e.msg }

type apiError struct {
	status  int
	message string
	problem json.RawMessage
}

func (e *apiError) Error() string { return e.message }

type action func(ctx context.Context, c *client.Client, stdin io.Reader) (*http.Response, error)

type failure struct {
	Error   string          `json:"error"`
	Status  int             `json:"status"`
	Problem json.RawMessage `json:"problem"`
}

func run(ctx context.Context, args []string, getenv func(string) string, stdin io.Reader, stdout, stderr io.Writer) int {
	if len(args) == 1 && (args[0] == "help" || args[0] == "-h" || args[0] == "--help") {
		_, _ = io.WriteString(stdout, usage)
		return 0
	}
	act, err := parse(args)
	if err != nil {
		return fail(stderr, err, 2)
	}
	c, err := newClient(getenv)
	if err != nil {
		return fail(stderr, err, 2)
	}
	resp, err := act(ctx, c, stdin)
	if err != nil {
		return fail(stderr, err, 1)
	}
	defer func() { _ = resp.Body.Close() }()
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return fail(stderr, fmt.Errorf("lecture de la réponse: %w", err), 1)
	}
	if len(body) > maxBody {
		return fail(stderr, &apiError{status: resp.StatusCode, message: "réponse trop volumineuse"}, 1)
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return fail(stderr, toAPIError(resp, body), 1)
	}
	if !json.Valid(body) {
		return fail(stderr, &apiError{status: resp.StatusCode, message: "réponse non JSON"}, 1)
	}
	_, _ = stdout.Write(append(body, '\n'))
	return 0
}

func fail(w io.Writer, err error, code int) int {
	f := failure{Error: err.Error()}
	var ae *apiError
	if errors.As(err, &ae) {
		f.Status, f.Problem = ae.status, ae.problem
	}
	if _, ok := errors.AsType[usageError](err); ok {
		f.Error += " (voir wt help)"
	}
	out, _ := json.Marshal(f)
	_, _ = w.Write(append(out, '\n'))
	return code
}

func toAPIError(resp *http.Response, body []byte) *apiError {
	e := &apiError{status: resp.StatusCode, message: resp.Status}
	if !json.Valid(body) {
		return e
	}
	e.problem = body
	var p struct {
		Detail string `json:"detail"`
		Title  string `json:"title"`
	}
	if json.Unmarshal(body, &p) == nil {
		switch {
		case p.Detail != "":
			e.message = p.Detail
		case p.Title != "":
			e.message = p.Title
		}
	}
	return e
}

func newClient(getenv func(string) string) (*client.Client, error) {
	base, token := strings.TrimSpace(getenv("WT_URL")), strings.TrimSpace(getenv("WT_TOKEN"))
	if base == "" || token == "" {
		return nil, usageError{"WT_URL et WT_TOKEN sont obligatoires"}
	}
	u, err := url.Parse(base)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return nil, usageError{"WT_URL invalide : attendu une origine http(s), ex. https://wt.example"}
	}
	if u.Scheme == "http" && !isLoopback(u.Hostname()) {
		return nil, usageError{"WT_URL en http:// refusé hors boucle locale : utiliser https://"}
	}
	c, err := client.NewClient(strings.TrimRight(base, "/"),
		client.WithHTTPClient(&http.Client{Timeout: httpTimeout}),
		client.WithRequestEditorFn(func(_ context.Context, r *http.Request) error {
			r.Header.Set("Authorization", "Bearer "+token)
			r.Header.Set("Accept", jsonType)
			return nil
		}))
	if err != nil {
		return nil, usageError{"WT_URL invalide"}
	}
	return c, nil
}

func newFlags(name string) *flag.FlagSet {
	fs := flag.NewFlagSet(name, flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	return fs
}

func parseFlags(fs *flag.FlagSet, args []string, required ...string) (map[string]bool, error) {
	if err := fs.Parse(args); err != nil {
		return nil, usageError{err.Error()}
	}
	if fs.NArg() > 0 {
		return nil, usageError{"argument inattendu : " + fs.Arg(0)}
	}
	set := map[string]bool{}
	fs.Visit(func(f *flag.Flag) { set[f.Name] = true })
	for _, r := range required {
		if !set[r] {
			return nil, usageError{"option obligatoire : --" + r}
		}
	}
	return set, nil
}

func parse(args []string) (action, error) {
	if len(args) < 2 {
		return nil, usageError{"commande attendue"}
	}
	name, rest := args[0]+" "+args[1], args[2:]
	switch name {
	case "profile get":
		if _, err := parseFlags(newFlags(name), rest); err != nil {
			return nil, err
		}
		return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
			return c.GetProfile(ctx)
		}, nil
	case "offers exists":
		fs := newFlags(name)
		u := fs.String("url", "", "")
		if _, err := parseFlags(fs, rest, "url"); err != nil {
			return nil, err
		}
		return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
			return c.OfferExists(ctx, &client.OfferExistsParams{Url: *u})
		}, nil
	case "offers add":
		fs := newFlags(name)
		src := fs.String("json", "", "")
		data := fs.String("data", "", "")
		set, err := parseFlags(fs, rest)
		if err != nil {
			return nil, err
		}
		if set["json"] == set["data"] {
			return nil, usageError{"exactement une option parmi --json et --data est obligatoire"}
		}
		return func(ctx context.Context, c *client.Client, stdin io.Reader) (*http.Response, error) {
			var raw []byte
			var err error
			if set["data"] {
				raw, err = checkJSON([]byte(*data))
			} else {
				raw, err = readJSON(*src, stdin)
			}
			if err != nil {
				return nil, err
			}
			return c.UpsertOfferWithBody(ctx, jsonType, bytes.NewReader(raw))
		}, nil
	case "offers list":
		return parseList(name, rest)
	case "offers expire":
		fs := newFlags(name)
		id := fs.Int64("id", 0, "")
		if _, err := parseFlags(fs, rest, "id"); err != nil {
			return nil, err
		}
		if *id <= 0 {
			return nil, usageError{"--id doit être un entier positif"}
		}
		return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
			return c.ExpireOffer(ctx, *id)
		}, nil
	case "runs start":
		fs := newFlags(name)
		kind := fs.String("kind", "", "")
		if _, err := parseFlags(fs, rest, "kind"); err != nil {
			return nil, err
		}
		return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
			return c.StartAgentRun(ctx, client.StartAgentRunJSONRequestBody{Kind: client.AgentRunKind(*kind)})
		}, nil
	case "runs finish":
		return parseFinish(name, rest)
	case "runs claim-request":
		if _, err := parseFlags(newFlags(name), rest); err != nil {
			return nil, err
		}
		return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
			return c.ClaimRunRequest(ctx)
		}, nil
	case "sources list":
		fs := newFlags(name)
		enabled := fs.Bool("enabled", false, "")
		set, err := parseFlags(fs, rest)
		if err != nil {
			return nil, err
		}
		p := &client.ListSourcesParams{}
		if set["enabled"] {
			p.Enabled = enabled
		}
		return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
			return c.ListSources(ctx, p)
		}, nil
	}
	return nil, usageError{"commande inconnue : " + args[0] + " " + args[1]}
}

func parseList(name string, args []string) (action, error) {
	fs := newFlags(name)
	status := fs.String("status", "", "")
	kind := fs.String("kind", "", "")
	minScore := fs.Int("min-score", 0, "")
	q := fs.String("q", "", "")
	sort := fs.String("sort", "", "")
	limit := fs.Int("limit", 0, "")
	cursor := fs.String("cursor", "", "")
	set, err := parseFlags(fs, args)
	if err != nil {
		return nil, err
	}
	p := &client.ListOffersParams{}
	if set["status"] {
		p.Status = ptr(client.OfferStatus(*status))
	}
	if set["kind"] {
		p.Kind = ptr(client.OfferKind(*kind))
	}
	if set["min-score"] {
		p.MinScore = minScore
	}
	if set["q"] {
		p.Q = q
	}
	if set["sort"] {
		p.Sort = ptr(client.ListOffersParamsSort(*sort))
	}
	if set["limit"] {
		p.Limit = limit
	}
	if set["cursor"] {
		p.Cursor = cursor
	}
	return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
		return c.ListOffers(ctx, p)
	}, nil
}

func parseFinish(name string, args []string) (action, error) {
	fs := newFlags(name)
	id := fs.Int64("id", 0, "")
	status := fs.String("status", "", "")
	summary := fs.String("summary", "", "")
	sources := fs.String("sources", "", "")
	added := fs.Int("added", 0, "")
	errMsg := fs.String("error", "", "")
	set, err := parseFlags(fs, args, "id", "status")
	if err != nil {
		return nil, err
	}
	if *id <= 0 {
		return nil, usageError{"--id doit être un entier positif"}
	}
	body := struct {
		Status      string          `json:"status"`
		Summary     *string         `json:"summary,omitempty"`
		Sources     json.RawMessage `json:"sources,omitempty"`
		OffersAdded *int            `json:"offers_added,omitempty"`
		Error       *string         `json:"error,omitempty"`
	}{Status: *status}
	if set["summary"] {
		body.Summary = summary
	}
	if set["sources"] {
		if !json.Valid([]byte(*sources)) {
			return nil, usageError{"--sources n'est pas un JSON valide"}
		}
		body.Sources = json.RawMessage(*sources)
	}
	if set["added"] {
		body.OffersAdded = added
	}
	if set["error"] {
		body.Error = errMsg
	}
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, usageError{err.Error()}
	}
	return func(ctx context.Context, c *client.Client, _ io.Reader) (*http.Response, error) {
		return c.FinishAgentRunWithBody(ctx, *id, jsonType, bytes.NewReader(raw))
	}, nil
}

func readJSON(src string, stdin io.Reader) ([]byte, error) {
	r := stdin
	if src != "-" {
		f, err := os.Open(src) //nolint:gosec
		if err != nil {
			return nil, fmt.Errorf("ouverture de %s: %w", src, err)
		}
		defer func() { _ = f.Close() }()
		r = f
	}
	raw, err := io.ReadAll(io.LimitReader(r, maxInput+1))
	if err != nil {
		return nil, fmt.Errorf("lecture de l'offre: %w", err)
	}
	return checkJSON(raw)
}

func checkJSON(raw []byte) ([]byte, error) {
	if len(raw) > maxInput {
		return nil, fmt.Errorf("offre trop volumineuse (%d octets maximum)", maxInput)
	}
	if !json.Valid(raw) {
		return nil, errors.New("l'offre n'est pas un JSON valide")
	}
	return raw, nil
}

func ptr[T any](v T) *T { return &v }

func isLoopback(host string) bool {
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}
