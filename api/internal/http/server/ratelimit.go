package server

import (
	"net"
	"net/netip"
	"strings"
	"sync"
	"time"
)

const sweepThreshold = 1024

type bucket struct {
	count   int
	resetAt time.Time
}

type limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	now    func() time.Time
	hits   map[string]*bucket
}

func newLimiter(attempts int, window time.Duration) *limiter {
	return &limiter{max: attempts, window: window, now: time.Now, hits: map[string]*bucket{}}
}

func (l *limiter) allow(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	if len(l.hits) > sweepThreshold {
		for k, b := range l.hits {
			if !now.Before(b.resetAt) {
				delete(l.hits, k)
			}
		}
	}
	b, ok := l.hits[key]
	if !ok || !now.Before(b.resetAt) {
		b = &bucket{resetAt: now.Add(l.window)}
		l.hits[key] = b
	}
	if b.count >= l.max {
		return false, b.resetAt.Sub(now)
	}
	b.count++
	return true, 0
}

func clientIP(remoteAddr string, forwardedFor []string) string {
	if len(forwardedFor) > 0 {
		last := forwardedFor[len(forwardedFor)-1]
		last = strings.TrimSpace(last[strings.LastIndex(last, ",")+1:])
		if ip, err := netip.ParseAddr(last); err == nil {
			return rateKey(ip)
		}
	}
	host, _, err := net.SplitHostPort(remoteAddr)
	if err != nil {
		return remoteAddr
	}
	if ip, err := netip.ParseAddr(host); err == nil {
		return rateKey(ip)
	}
	return host
}

func rateKey(ip netip.Addr) string {
	ip = ip.Unmap()
	if ip.Is6() {
		return netip.PrefixFrom(ip, 64).Masked().Addr().String()
	}
	return ip.String()
}
