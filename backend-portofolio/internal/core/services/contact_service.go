package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"backend-portofolio/internal/websocket"
	"context"
	"fmt"
	"html"
	"log"
	"net/mail"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	contactNameMax    = 100
	contactEmailMax   = 254
	contactMessageMin = 10
	contactMessageMax = 5000
	// at most this many messages per hour site-wide: bounds spam even when
	// the per-IP limit is dodged (rotating proxies, forged forwarding headers)
	contactHourlyCap = 30
	// the same email + message again within this window is a double submit
	contactDupWindow = 10 * time.Minute
	// read messages beyond the newest contactKeep are pruned (free DB quota)
	contactKeep      = 2000
	contactListLimit = 500
	// keys the admin inbox and its unread badge listen on for live updates
	contactChangeKey = "/api/admin/messages"
	contactUnreadKey = "/api/admin/messages/unread"
)

type contactService struct {
	repo   ports.ContactRepository
	mailer ports.Mailer
	to     string
	now    func() time.Time
	// background runner for the email notification (inline in tests)
	spawn func(func())
}

func NewContactService(repo ports.ContactRepository, mailer ports.Mailer, contactEmail string) ports.ContactService {
	return &contactService{
		repo:   repo,
		mailer: mailer,
		to:     strings.TrimSpace(contactEmail),
		now:    time.Now,
		spawn:  func(f func()) { go f() },
	}
}

func (s *contactService) Submit(ctx context.Context, req dto.ContactReq) error {
	if strings.TrimSpace(req.Website) != "" {
		return nil // honeypot filled: a bot. Pretend it worked.
	}
	name, email, message, err := CleanContact(req)
	if err != nil {
		return err
	}
	now := s.now()
	if dup, err := s.repo.ExistsRecent(ctx, email, message, now.Add(-contactDupWindow)); err != nil {
		return err
	} else if dup {
		return nil
	}
	if n, err := s.repo.CountSince(ctx, now.Add(-time.Hour)); err != nil {
		return err
	} else if n >= contactHourlyCap {
		return domain.ErrRateLimited
	}

	notify := s.mailer.Enabled() && s.to != ""
	m := &domain.ContactMessage{Name: name, Email: email, Message: message, EmailStatus: domain.MailOff, CreatedAt: now}
	if notify {
		m.EmailStatus = domain.MailPending
	}
	if err := s.repo.Create(ctx, m); err != nil {
		return err
	}
	if err := s.repo.Prune(ctx, contactKeep); err != nil {
		log.Printf("[contact] prune: %v", err)
	}
	s.changed()
	if notify {
		msg := *m
		s.spawn(func() { s.notify(msg) })
	}
	return nil
}

// notify emails the owner; its outcome is recorded on the message.
func (s *contactService) notify(m domain.ContactMessage) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	status := domain.MailSent
	if err := s.mailer.Send(ctx, contactMail(s.to, m)); err != nil {
		log.Printf("[contact] notify #%d: %v", m.ID, err)
		status = domain.MailFailed
	}
	if err := s.repo.SetEmailStatus(ctx, m.ID, status); err != nil {
		log.Printf("[contact] status #%d: %v", m.ID, err)
	}
	s.changed()
}

// changed tells open admin tabs to refresh the inbox and the badge.
func (s *contactService) changed() {
	hub := websocket.GetHub()
	hub.BroadcastEvent("change", contactChangeKey)
	hub.BroadcastEvent("change", contactUnreadKey)
}

func (s *contactService) List(ctx context.Context) ([]domain.ContactMessage, error) {
	return s.repo.List(ctx, contactListLimit)
}

func (s *contactService) UnreadCount(ctx context.Context) (int64, error) {
	return s.repo.CountUnread(ctx)
}

func (s *contactService) SetRead(ctx context.Context, id uint, read bool) error {
	if err := s.repo.SetRead(ctx, id, read); err != nil {
		return err
	}
	s.changed()
	return nil
}

func (s *contactService) Delete(ctx context.Context, id uint) error {
	if err := s.repo.Delete(ctx, id); err != nil {
		return err
	}
	s.changed()
	return nil
}

// CleanContact trims and validates the form fields, returning them cleaned:
// control characters and bidi overrides are removed (the name also loses
// line breaks, so it is safe in a mail header), and the email must be a bare
// address. Errors are *domain.ValidationError with a message for the visitor.
func CleanContact(req dto.ContactReq) (name, email, message string, err error) {
	name = strings.Join(strings.Fields(stripControls(req.Name, false)), " ")
	email = strings.TrimSpace(req.Email)
	message = strings.TrimSpace(stripControls(strings.ReplaceAll(req.Message, "\r\n", "\n"), true))

	switch n := utf8.RuneCountInString(name); {
	case n == 0:
		return "", "", "", domain.NewValidationError("Nama wajib diisi.")
	case n > contactNameMax:
		return "", "", "", domain.NewValidationError(fmt.Sprintf("Nama maksimal %d karakter.", contactNameMax))
	}
	if addr, perr := mail.ParseAddress(email); perr != nil || addr.Address != email ||
		len(email) > contactEmailMax || strings.ContainsAny(email, " \r\n") {
		return "", "", "", domain.NewValidationError("Alamat email tidak valid.")
	}
	switch n := utf8.RuneCountInString(message); {
	case n < contactMessageMin:
		return "", "", "", domain.NewValidationError(fmt.Sprintf("Pesan minimal %d karakter.", contactMessageMin))
	case n > contactMessageMax:
		return "", "", "", domain.NewValidationError(fmt.Sprintf("Pesan maksimal %d karakter.", contactMessageMax))
	}
	return name, email, message, nil
}

// stripControls drops control characters (keeping \n and \t when multiline)
// and the bidi override characters that can make text read backwards.
func stripControls(s string, multiline bool) string {
	return strings.Map(func(r rune) rune {
		switch {
		case multiline && (r == '\n' || r == '\t'):
			return r
		case unicode.IsControl(r),
			r >= 0x202A && r <= 0x202E,
			r >= 0x2066 && r <= 0x2069:
			return -1
		}
		return r
	}, s)
}

// contactMail is the owner's notification; every user value is escaped.
func contactMail(to string, m domain.ContactMessage) ports.Mail {
	when := m.CreatedAt.In(jakarta()).Format("2 Jan 2006 15:04 MST")
	text := fmt.Sprintf("Pesan baru dari portofolio\n\nNama: %s\nEmail: %s\nWaktu: %s\n\n%s\n\nBalas email ini untuk menjawab langsung.",
		m.Name, m.Email, when, m.Message)
	body := strings.ReplaceAll(html.EscapeString(m.Message), "\n", "<br>")
	htmlBody := fmt.Sprintf(`<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1d1d1f">
<h2 style="margin:0 0 12px">Pesan baru dari portofolio</h2>
<p style="margin:0"><b>Nama:</b> %s<br><b>Email:</b> %s<br><b>Waktu:</b> %s</p>
<div style="margin:16px 0;padding:12px 16px;border-left:3px solid #e9b35a;background:#faf7f0">%s</div>
<p style="color:#6e6e73;font-size:13px">Balas email ini untuk menjawab langsung. Semua pesan juga tersimpan di Inbox admin.</p>
</div>`, html.EscapeString(m.Name), html.EscapeString(m.Email), when, body)
	return ports.Mail{
		To:      to,
		ReplyTo: m.Email,
		Subject: "Pesan baru dari portofolio: " + m.Name,
		Text:    text,
		HTML:    htmlBody,
	}
}

func jakarta() *time.Location {
	if loc, err := time.LoadLocation("Asia/Jakarta"); err == nil {
		return loc
	}
	return time.FixedZone("WIB", 7*3600)
}
