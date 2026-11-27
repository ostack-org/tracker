package identity

import (
	"net"
	"net/http"
	"sync"
	"time"
)

// limiter is a fixed-window, per-process limit. Multiple replicas or a reverse
// proxy need a shared limit in front (the remote address is the proxy's).
type limiter struct {
	mu     sync.Mutex
	max    int
	window time.Duration
	start  time.Time
	hits   map[string]int
}

func (l *limiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if now := time.Now(); now.Sub(l.start) > l.window {
		l.start, l.hits = now, map[string]int{}
	}
	l.hits[key]++
	return l.hits[key] <= l.max
}

func remoteIP(r *http.Request) string {
	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return ip
}
