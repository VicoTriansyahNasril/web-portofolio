package services

import "testing"

func TestValidLink(t *testing.T) {
	ok := []string{
		"", "  ", "https://github.com/x/y", "http://example.com",
		"/og/cover.png", "mailto:me@example.com", "HTTPS://EXAMPLE.COM",
	}
	for _, s := range ok {
		if err := validLink("url", s); err != nil {
			t.Errorf("validLink(%q) = %v, want ok", s, err)
		}
	}
	bad := []string{
		"javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,<script>",
		"vbscript:x", "//evil.com/x", "/\\evil.com", "https://", "ftp://x.com",
		"mailto:", "example.com",
	}
	for _, s := range bad {
		if err := validLink("url", s); err == nil {
			t.Errorf("validLink(%q) = nil, want error", s)
		}
	}
}
