package middleware

import (
	"net"
	"net/netip"
	"strings"

	"github.com/gin-gonic/gin"
)

// ClientIPHeader is an internal request header carrying the resolved client
// address. ClientIP() overwrites whatever the caller sent in it, and the
// router sets gin's TrustedPlatform to it, so c.ClientIP() everywhere
// (rate limits, analytics, websocket) uses the resolved value.
const ClientIPHeader = "X-Portfolio-Client-Ip"

var cgnat = netip.MustParsePrefix("100.64.0.0/10")

// internalIP: addresses of the hosting provider's own load balancers and
// containers, never a real visitor.
func internalIP(a netip.Addr) bool {
	return a.IsPrivate() || a.IsLoopback() || a.IsLinkLocalUnicast() ||
		a.IsUnspecified() || cgnat.Contains(a)
}

func parseIP(s string) (netip.Addr, bool) {
	a, err := netip.ParseAddr(strings.TrimSpace(s))
	if err != nil {
		return netip.Addr{}, false
	}
	return a.Unmap(), true
}

// ResolveClientIP picks the visitor's address from the forwarding chain.
//
// X-Forwarded-For is read right to left, because only the right end is
// written by infrastructure we trust; anything to the left may be forged by
// the client. Internal hops (the host's load balancers) are skipped, then
// `hops` more public proxies (e.g. 1 for a Vercel rewrite in front). When
// the chain is shorter than expected (a browser connecting directly, such as
// the websocket) the leftmost public address seen is used.
func ResolveClientIP(remoteAddr string, xff []string, hops int) string {
	remote := remoteAddr
	if h, _, err := net.SplitHostPort(remoteAddr); err == nil {
		remote = h
	}
	chain := []string{}
	for _, v := range xff {
		for _, p := range strings.Split(v, ",") {
			if p = strings.TrimSpace(p); p != "" {
				chain = append(chain, p)
			}
		}
	}
	chain = append(chain, remote)

	best := remote
	if a, ok := parseIP(remote); ok {
		best = a.String()
	}
	i := len(chain) - 1
	for ; i >= 0; i-- {
		a, ok := parseIP(chain[i])
		if !ok {
			return best
		}
		best = a.String()
		if !internalIP(a) {
			break
		}
	}
	if i < 0 {
		return best
	}
	for h := 0; h < hops && i > 0; h++ {
		a, ok := parseIP(chain[i-1])
		if !ok {
			break
		}
		i--
		best = a.String()
	}
	return best
}

// ClientIP resolves the client address once per request (see
// ResolveClientIP). Must run before anything that calls c.ClientIP().
func ClientIP(hops int) gin.HandlerFunc {
	return func(c *gin.Context) {
		ip := ResolveClientIP(c.Request.RemoteAddr, c.Request.Header.Values("X-Forwarded-For"), hops)
		c.Request.Header.Set(ClientIPHeader, ip)
		c.Next()
	}
}
