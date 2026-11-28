package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"errors"
	"strings"
	"testing"
)

func isValidationErr(err error) bool {
	var ve *domain.ValidationError
	return errors.As(err, &ve)
}

func TestValidateJournalSlug(t *testing.T) {
	ok := []string{"a", "menulis-lagi", "go-websocket-tanpa-drama", "v2", "rilis-panel-admin-v2"}
	for _, s := range ok {
		if err := ValidateJournalSlug(s); err != nil {
			t.Errorf("slug %q: unexpected error %v", s, err)
		}
	}
	bad := []string{"", "Menulis", "a--b", "-a", "a-", "a b", "a_b", "é", strings.Repeat("a", 161)}
	for _, s := range bad {
		if err := ValidateJournalSlug(s); !isValidationErr(err) {
			t.Errorf("slug %q: want validation error, got %v", s, err)
		}
	}
}

func TestValidateJournalBlocks(t *testing.T) {
	got, err := ValidateJournalBlocks(nil)
	if err != nil || got == nil || len(got) != 0 {
		t.Fatalf("nil body: want empty non-nil slice, got %#v, %v", got, err)
	}

	in := []dto.JournalBlockReq{
		{T: "p", Text: "x"}, {T: "h", Text: "x"}, {T: "quote", Text: "x"},
		{T: "list", Items: []string{"a"}}, {T: "code", Lang: "go", Text: "x"},
	}
	got, err = ValidateJournalBlocks(in)
	if err != nil || len(got) != 5 || got[4].Lang != "go" || got[3].Items[0] != "a" {
		t.Fatalf("valid blocks: got %#v, %v", got, err)
	}

	for _, typ := range []string{"", "img", "P", "paragraph"} {
		_, err := ValidateJournalBlocks([]dto.JournalBlockReq{{T: "p"}, {T: typ}})
		if !isValidationErr(err) {
			t.Errorf("type %q: want validation error, got %v", typ, err)
		}
	}
}

func TestComputeReadMinutes(t *testing.T) {
	words := func(n int) string { return strings.TrimSpace(strings.Repeat("w ", n)) }
	cases := []struct {
		name string
		body []domain.JournalBlock
		want int
	}{
		{"empty", nil, 1},
		{"short", []domain.JournalBlock{{T: "p", Text: "halo dunia"}}, 1},
		{"exactly 200", []domain.JournalBlock{{T: "p", Text: words(200)}}, 1},
		{"201 rounds up", []domain.JournalBlock{{T: "p", Text: words(200)}, {T: "h", Text: "x"}}, 2},
		{"list items count", []domain.JournalBlock{{T: "list", Items: []string{words(300), words(100)}}}, 2},
		{"1000 words", []domain.JournalBlock{{T: "p", Text: words(600)}, {T: "code", Text: words(400)}}, 5},
	}
	for _, c := range cases {
		if got := ComputeReadMinutes(c.body); got != c.want {
			t.Errorf("%s: got %d, want %d", c.name, got, c.want)
		}
	}
}

func TestApplyJournalReq(t *testing.T) {
	valid := func() dto.JournalReq {
		return dto.JournalReq{
			Slug: "hello-world", Title: " Hello ", Kind: "rilis", Date: "2026-11-28",
			Tags: []string{" go ", "", "web"}, Body: []dto.JournalBlockReq{{T: "p", Text: "one two"}},
		}
	}

	var e domain.JournalEntry
	if err := applyJournalReq(&e, valid()); err != nil {
		t.Fatal(err)
	}
	if e.Title != "Hello" || !e.Published || e.ReadMinutes != 1 || e.Date.Format("2006-01-02") != "2026-11-28" {
		t.Errorf("unexpected entry: %+v", e)
	}
	if len(e.Tags) != 2 || e.Tags[0] != "go" {
		t.Errorf("tags not normalised: %#v", e.Tags)
	}

	r := valid()
	f := false
	r.Published = &f
	r.ReadMinutes = 9
	if err := applyJournalReq(&e, r); err != nil || e.Published || e.ReadMinutes != 9 {
		t.Errorf("explicit published=false/read_minutes not kept: %+v %v", e, err)
	}

	r = valid()
	r.Tags = nil
	if err := applyJournalReq(&e, r); err != nil || e.Tags == nil {
		t.Errorf("nil tags must become empty slice: %#v %v", e.Tags, err)
	}

	bad := map[string]func(*dto.JournalReq){
		"no title":    func(r *dto.JournalReq) { r.Title = "  " },
		"no slug":     func(r *dto.JournalReq) { r.Slug = "" },
		"bad slug":    func(r *dto.JournalReq) { r.Slug = "Hello World" },
		"bad kind":    func(r *dto.JournalReq) { r.Kind = "blog" },
		"empty kind":  func(r *dto.JournalReq) { r.Kind = "" },
		"bad date":    func(r *dto.JournalReq) { r.Date = "28-11-2026" },
		"empty date":  func(r *dto.JournalReq) { r.Date = "" },
		"bad block t": func(r *dto.JournalReq) { r.Body = []dto.JournalBlockReq{{T: "img"}} },
	}
	for name, mut := range bad {
		r := valid()
		mut(&r)
		if err := applyJournalReq(&domain.JournalEntry{}, r); !isValidationErr(err) {
			t.Errorf("%s: want validation error, got %v", name, err)
		}
	}
}

func TestCredentialsMatch(t *testing.T) {
	s := &authService{adminEmail: "a@b.c", adminPass: "secret"}
	if !s.credentialsMatch("a@b.c", "secret") {
		t.Error("valid credentials rejected")
	}
	for _, c := range [][2]string{{"a@b.c", "nope"}, {"x@b.c", "secret"}, {"", ""}, {"a@b.c", "secret "}} {
		if s.credentialsMatch(c[0], c[1]) {
			t.Errorf("accepted %q/%q", c[0], c[1])
		}
	}
	empty := &authService{}
	if empty.credentialsMatch("", "") {
		t.Error("empty configured credentials must never match")
	}
}
