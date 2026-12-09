package server

import (
	"net/http"
	"strconv"
	"time"

	"github.com/getkin/kin-openapi/openapi3"
	"github.com/go-chi/chi/v5"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/collectors"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

const unknownOperation = "unknown"

type metrics struct {
	registry   *prometheus.Registry
	durations  *prometheus.HistogramVec
	operations map[string]string
}

func newMetrics(doc *openapi3.T) (*metrics, error) {
	m := &metrics{
		registry: prometheus.NewRegistry(),
		durations: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Name:    "http_request_duration_seconds",
			Help:    "Durée des requêtes HTTP par opération et code de réponse.",
			Buckets: prometheus.DefBuckets,
		}, []string{"operation", "code"}),
		operations: make(map[string]string),
	}
	for _, c := range []prometheus.Collector{
		collectors.NewGoCollector(),
		collectors.NewProcessCollector(collectors.ProcessCollectorOpts{}),
		m.durations,
	} {
		if err := m.registry.Register(c); err != nil {
			return nil, err
		}
	}
	for path, item := range doc.Paths.Map() {
		for method, op := range item.Operations() {
			m.operations[method+" "+path] = op.OperationID
		}
	}
	return m, nil
}

func (m *metrics) handler() http.Handler {
	return promhttp.HandlerFor(m.registry, promhttp.HandlerOpts{})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (r *statusRecorder) WriteHeader(code int) {
	r.status = code
	r.ResponseWriter.WriteHeader(code)
}

func (r *statusRecorder) Unwrap() http.ResponseWriter { return r.ResponseWriter }

func (m *metrics) observe(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		op := unknownOperation
		if rc := chi.RouteContext(r.Context()); rc != nil {
			if name := m.operations[r.Method+" "+rc.RoutePattern()]; name != "" {
				op = name
			}
		}
		m.durations.WithLabelValues(op, strconv.Itoa(rec.status)).Observe(time.Since(start).Seconds())
	})
}
