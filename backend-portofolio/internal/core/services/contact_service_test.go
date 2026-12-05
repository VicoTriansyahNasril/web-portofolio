package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

type fakeContactRepo struct {
	msgs   []domain.ContactMessage
	status map[uint]string
}

func (r *fakeContactRepo) Create(_ context.Context, m *domain.ContactMessage) error {
	m.ID = uint(len(r.msgs) + 1)
	r.msgs = append(r.msgs, *m)
	return nil
}
func (r *fakeContactRepo) CountSince(_ context.Context, since time.Time) (int64, error) {
	var n int64
	for _, m := range r.msgs {
		if !m.CreatedAt.Before(since) {
			n++
		}
	}
	return n, nil
}
func (r *fakeContactRepo) ExistsRecent(_ context.Context, email, msg string, since time.Time) (bool, error) {
	for _, m := range r.msgs {
		if m.Email == email && m.Message == msg && !m.CreatedAt.Before(since) {
			return true, nil
		}
	}
	return false, nil
}
func (r *fakeContactRepo) List(context.Context, int) ([]domain.ContactMessage, error) {
	return r.msgs, nil
}
func (r *fakeContactRepo) CountUnread(context.Context) (int64, error) { return 0, nil }
func (r *fakeContactRepo) SetRead(context.Context, uint, bool) error  { return nil }
func (r *fakeContactRepo) SetEmailStatus(_ context.Context, id uint, s string) error {
	if r.status == nil {
		r.status = map[uint]string{}
	}
	r.status[id] = s
	return nil
}
func (r *fakeContactRepo) Delete(context.Context, uint) error { return nil }
func (r *fakeContactRepo) Prune(context.Context, int) error   { return nil }

type fakeMailer struct {
	enabled bool
	err     error
	sent    []ports.Mail
}

func (m *fakeMailer) Enabled() bool { return m.enabled }
func (m *fakeMailer) Send(_ context.Context, mail ports.Mail) error {
	m.sent = append(m.sent, mail)
	return m.err
}

func newTestContact(repo *fakeContactRepo, mailer *fakeMailer, now time.Time) *contactService {
	s := NewContactService(repo, mailer, "owner@example.com").(*contactService)
	s.now = func() time.Time { return now }
	s.spawn = func(f func()) { f() }
	return s
}

var okReq = dto.ContactReq{Name: "Budi", Email: "budi@example.com", Message: "Halo, saya tertarik bekerja sama."}

func TestCleanContact(t *testing.T) {
	name, email, msg, err := CleanContact(dto.ContactReq{
		Name:    "  Budi \r\nBcc: evil@x.com ‮ ",
		Email:   " budi@example.com ",
		Message: "  Baris satu\r\nBaris dua\x00  ",
	})
	if err != nil {
		t.Fatal(err)
	}
	if name != "Budi Bcc: evil@x.com" || email != "budi@example.com" || msg != "Baris satu\nBaris dua" {
		t.Fatalf("got %q %q %q", name, email, msg)
	}

	bad := map[string]dto.ContactReq{
		"no name":        {Name: " ", Email: okReq.Email, Message: okReq.Message},
		"long name":      {Name: strings.Repeat("a", 101), Email: okReq.Email, Message: okReq.Message},
		"display name":   {Name: "B", Email: "Budi <budi@example.com>", Message: okReq.Message},
		"header inject":  {Name: "B", Email: "budi@example.com\r\nBcc: x@y.z", Message: okReq.Message},
		"not an email":   {Name: "B", Email: "budi", Message: okReq.Message},
		"short message":  {Name: "B", Email: okReq.Email, Message: "hai"},
		"long message":   {Name: "B", Email: okReq.Email, Message: strings.Repeat("é", 5001)},
		"spaces message": {Name: "B", Email: okReq.Email, Message: "          \n\n   "},
	}
	for label, req := range bad {
		_, _, _, err := CleanContact(req)
		var ve *domain.ValidationError
		if !errors.As(err, &ve) {
			t.Errorf("%s: want ValidationError, got %v", label, err)
		}
	}
}

func TestSubmitStoresAndNotifies(t *testing.T) {
	repo, mailer := &fakeContactRepo{}, &fakeMailer{enabled: true}
	s := newTestContact(repo, mailer, time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC))
	if err := s.Submit(context.Background(), dto.ContactReq{
		Name: "<b>Budi</b>", Email: okReq.Email, Message: "Halo <script>alert(1)</script> & salam",
	}); err != nil {
		t.Fatal(err)
	}
	if len(repo.msgs) != 1 || repo.status[1] != domain.MailSent {
		t.Fatalf("stored %v, status %v", repo.msgs, repo.status)
	}
	m := mailer.sent[0]
	if m.To != "owner@example.com" || m.ReplyTo != okReq.Email {
		t.Errorf("to/reply-to = %q/%q", m.To, m.ReplyTo)
	}
	if strings.Contains(m.HTML, "<script>") || strings.Contains(m.HTML, "<b>Budi</b>") ||
		!strings.Contains(m.HTML, "&lt;script&gt;") {
		t.Errorf("html not escaped: %s", m.HTML)
	}
}

func TestSubmitKeepsMessageWhenMailFails(t *testing.T) {
	repo := &fakeContactRepo{}
	s := newTestContact(repo, &fakeMailer{enabled: true, err: errors.New("smtp blocked")}, time.Now())
	if err := s.Submit(context.Background(), okReq); err != nil {
		t.Fatalf("visitor must not see the mail failure: %v", err)
	}
	if len(repo.msgs) != 1 || repo.status[1] != domain.MailFailed {
		t.Fatalf("stored %d, status %v", len(repo.msgs), repo.status)
	}
}

func TestSubmitWithoutMailer(t *testing.T) {
	repo, mailer := &fakeContactRepo{}, &fakeMailer{}
	s := newTestContact(repo, mailer, time.Now())
	if err := s.Submit(context.Background(), okReq); err != nil {
		t.Fatal(err)
	}
	if repo.msgs[0].EmailStatus != domain.MailOff || len(mailer.sent) != 0 {
		t.Fatalf("status %q, sent %d", repo.msgs[0].EmailStatus, len(mailer.sent))
	}
}

func TestSubmitHoneypotAndDuplicates(t *testing.T) {
	repo, mailer := &fakeContactRepo{}, &fakeMailer{enabled: true}
	now := time.Now()
	s := newTestContact(repo, mailer, now)

	bot := okReq
	bot.Website = "http://spam.example"
	if err := s.Submit(context.Background(), bot); err != nil || len(repo.msgs) != 0 {
		t.Fatalf("honeypot: err %v, stored %d", err, len(repo.msgs))
	}

	_ = s.Submit(context.Background(), okReq)
	_ = s.Submit(context.Background(), okReq) // double click
	if len(repo.msgs) != 1 || len(mailer.sent) != 1 {
		t.Fatalf("duplicate stored: %d msgs, %d mails", len(repo.msgs), len(mailer.sent))
	}

	s.now = func() time.Time { return now.Add(contactDupWindow + time.Second) }
	_ = s.Submit(context.Background(), okReq) // later: a new message
	if len(repo.msgs) != 2 {
		t.Fatalf("after window: %d msgs", len(repo.msgs))
	}
}

func TestSubmitHourlyCap(t *testing.T) {
	repo := &fakeContactRepo{}
	now := time.Now()
	s := newTestContact(repo, &fakeMailer{}, now)
	for i := 0; i < contactHourlyCap; i++ {
		req := okReq
		req.Message = strings.Repeat("x", 10) + string(rune('a'+i%26)) + strings.Repeat("y", i)
		if err := s.Submit(context.Background(), req); err != nil {
			t.Fatalf("message %d: %v", i, err)
		}
	}
	req := okReq
	req.Message = "satu lagi pesan baru"
	if err := s.Submit(context.Background(), req); !errors.Is(err, domain.ErrRateLimited) {
		t.Fatalf("over cap: want ErrRateLimited, got %v", err)
	}
	s.now = func() time.Time { return now.Add(time.Hour + time.Second) }
	if err := s.Submit(context.Background(), req); err != nil {
		t.Fatalf("next hour: %v", err)
	}
}
