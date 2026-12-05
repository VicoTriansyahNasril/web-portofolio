package middleware

import (
	"github.com/gin-gonic/gin"
)

// NoStore keeps browsers and CDNs from caching responses.
//
// Public content is deliberately not HTTP-cached: the frontend refetches
// right after a websocket "change" event, and a cached copy would show the
// old content. Repeated reads are absorbed server-side instead (see the
// cache package), which also lets the free database sleep.
func NoStore() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate")
		c.Header("Pragma", "no-cache")
		c.Header("Expires", "0")
		c.Next()
	}
}
