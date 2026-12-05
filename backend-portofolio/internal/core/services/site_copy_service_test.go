package services

import (
	"backend-portofolio/internal/core/domain"
	"errors"
	"fmt"
	"strings"
	"testing"
)

func TestNormalizeSiteCopy(t *testing.T) {
	got, err := NormalizeSiteCopy(map[string]string{
		"about.title":            "  Kenalan dengan\r\nyang *membangun.*  ",
		"home.available":         "off",
		"skills.group.backend-1": "Server",
		"footer.note":            "   ", // blank -> back to the default
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	want := map[string]string{
		"about.title":            "Kenalan dengan\nyang *membangun.*",
		"home.available":         "off",
		"skills.group.backend-1": "Server",
	}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for k, v := range want {
		if got[k] != v {
			t.Errorf("%s = %q, want %q", k, got[k], v)
		}
	}
}

func TestNormalizeSiteCopyRejects(t *testing.T) {
	tooMany := map[string]string{}
	for i := 0; i <= maxSiteCopyKeys; i++ {
		tooMany[fmt.Sprintf("k.%d", i)] = "x"
	}
	cases := map[string]map[string]string{
		"bad key":       {"About Title": "x"},
		"key too long":  {strings.Repeat("a", 101): "x"},
		"text too long": {"about.title": strings.Repeat("é", maxSiteCopyText+1)},
		"too many keys": tooMany,
	}
	for name, in := range cases {
		_, err := NormalizeSiteCopy(in)
		var ve *domain.ValidationError
		if !errors.As(err, &ve) {
			t.Errorf("%s: want a ValidationError, got %v", name, err)
		}
	}
}
