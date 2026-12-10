package server

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"time"

	"github.com/Juyuroto/Work-tracking/api/internal/http/problem"
)

const (
	defaultLimit  = 50
	maxLimit      = 200
	cursorInvalid = "Curseur invalide"
)

type cursor struct {
	ID    int64  `json:"i"`
	Score *int32 `json:"s,omitempty"`
	At    *int64 `json:"t,omitempty"`
}

func (c *cursor) afterID() *int64 {
	if c == nil {
		return nil
	}
	return &c.ID
}

func (c *cursor) afterScore() *int32 {
	if c == nil {
		return nil
	}
	return c.Score
}

func (c *cursor) afterTime() *time.Time {
	if c == nil || c.At == nil {
		return nil
	}
	t := time.UnixMicro(*c.At).UTC()
	return &t
}

func encodeCursor(c cursor) string {
	b, _ := json.Marshal(c)
	return base64.RawURLEncoding.EncodeToString(b)
}

func decodeCursor(s string) (*cursor, error) {
	raw, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		return nil, problem.New(http.StatusBadRequest, cursorInvalid)
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	var c cursor
	if err := dec.Decode(&c); err != nil || c.ID < 0 {
		return nil, problem.New(http.StatusBadRequest, cursorInvalid)
	}
	return &c, nil
}

func pageParams(cur *string, lim *int) (int, *cursor, error) {
	limit := defaultLimit
	if lim != nil {
		limit = *lim
	}
	if limit < 1 || limit > maxLimit {
		return 0, nil, problem.New(http.StatusBadRequest, "Limite invalide")
	}
	if cur == nil {
		return limit, nil, nil
	}
	c, err := decodeCursor(*cur)
	if err != nil {
		return 0, nil, err
	}
	return limit, c, nil
}

func paginate[R, I any](rows []R, limit int, conv func(R) I, key func(R) cursor) ([]I, *string) {
	var next *string
	if len(rows) > limit {
		rows = rows[:limit]
		s := encodeCursor(key(rows[limit-1]))
		next = &s
	}
	items := make([]I, len(rows))
	for i, r := range rows {
		items[i] = conv(r)
	}
	return items, next
}

func fetchSize(limit int) int32 {
	return int32(min(max(limit, 1), maxLimit) + 1)
}
