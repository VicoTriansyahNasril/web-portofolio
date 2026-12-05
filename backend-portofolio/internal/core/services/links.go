package services

import (
	"backend-portofolio/internal/core/domain"
	"net/url"
	"strings"
)

// validLink accepts an empty value, an in-site path ("/og/x.png") or an
// absolute http(s)/mailto URL. Anything else (javascript:, data:, vbscript:,
// protocol-relative "//host") is rejected: these values end up in href/src
// attributes on the public site, where a script URL would run for every
// visitor.
func validLink(field, raw string) error {
	s := strings.TrimSpace(raw)
	if s == "" {
		return nil
	}
	if strings.HasPrefix(s, "/") && !strings.HasPrefix(s, "//") && !strings.HasPrefix(s, "/\\") {
		return nil
	}
	u, err := url.Parse(s)
	if err == nil {
		switch strings.ToLower(u.Scheme) {
		case "http", "https":
			if u.Host != "" {
				return nil
			}
		case "mailto":
			if u.Opaque != "" {
				return nil
			}
		}
	}
	return domain.NewValidationError(field + " must be an http(s) URL")
}

// validLinks checks several fields at once, returning the first error.
func validLinks(fields ...[2]string) error {
	for _, f := range fields {
		if err := validLink(f[0], f[1]); err != nil {
			return err
		}
	}
	return nil
}
