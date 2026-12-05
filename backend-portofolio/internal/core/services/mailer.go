package services

import (
	"backend-portofolio/internal/core/ports"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"net/smtp"
	"strings"
	"time"
)

// NewMailer picks the notification channel: Resend (HTTPS, works on hosts
// that block SMTP such as Render's free tier) when RESEND_API_KEY is set,
// SMTP when it is fully configured, otherwise none (messages stay in the
// admin inbox only).
func NewMailer(resendKey, from, smtpHost, smtpPort, smtpUser, smtpPass string) ports.Mailer {
	switch {
	case resendKey != "":
		return &resendMailer{key: resendKey, from: from, url: "https://api.resend.com/emails",
			client: &http.Client{Timeout: 15 * time.Second}}
	case smtpHost != "" && smtpPort != "" && smtpUser != "" && smtpPass != "":
		return &smtpMailer{host: smtpHost, port: smtpPort, user: smtpUser, pass: smtpPass}
	default:
		return noMailer{}
	}
}

type noMailer struct{}

func (noMailer) Send(context.Context, ports.Mail) error {
	return fmt.Errorf("no mail provider configured")
}
func (noMailer) Enabled() bool { return false }

type resendMailer struct {
	key, from, url string
	client         *http.Client
}

func (m *resendMailer) Enabled() bool { return true }

func (m *resendMailer) Send(ctx context.Context, mail ports.Mail) error {
	payload := map[string]any{
		"from":    m.from,
		"to":      []string{mail.To},
		"subject": mail.Subject,
		"text":    mail.Text,
		"html":    mail.HTML,
	}
	if mail.ReplyTo != "" {
		payload["reply_to"] = mail.ReplyTo
	}
	body, _ := json.Marshal(payload)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, m.url, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+m.key)
	req.Header.Set("Content-Type", "application/json")
	res, err := m.client.Do(req)
	if err != nil {
		return fmt.Errorf("resend: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		msg, _ := io.ReadAll(io.LimitReader(res.Body, 512))
		return fmt.Errorf("resend: status %d: %s", res.StatusCode, strings.TrimSpace(string(msg)))
	}
	return nil
}

type smtpMailer struct {
	host, port, user, pass string
}

func (m *smtpMailer) Enabled() bool { return true }

func (m *smtpMailer) Send(ctx context.Context, mail ports.Mail) error {
	msg := buildMIME(m.user, mail)
	done := make(chan error, 1)
	go func() {
		auth := smtp.PlainAuth("", m.user, m.pass, m.host)
		done <- smtp.SendMail(net.JoinHostPort(m.host, m.port), auth, m.user, []string{mail.To}, msg)
	}()
	select {
	case err := <-done:
		if err != nil {
			return fmt.Errorf("smtp: %w", err)
		}
		return nil
	case <-ctx.Done():
		return fmt.Errorf("smtp: %w", ctx.Err())
	}
}

// buildMIME writes a multipart (text + html) message. Header values are
// stripped of line breaks and Q-encoded, so user input can't add headers.
func buildMIME(from string, mail ports.Mail) []byte {
	const boundary = "portfolio-contact-boundary"
	h := func(s string) string { return mime.QEncoding.Encode("utf-8", oneLine(s)) }
	var b strings.Builder
	fmt.Fprintf(&b, "From: %s\r\n", oneLine(from))
	fmt.Fprintf(&b, "To: %s\r\n", oneLine(mail.To))
	if mail.ReplyTo != "" {
		fmt.Fprintf(&b, "Reply-To: %s\r\n", oneLine(mail.ReplyTo))
	}
	fmt.Fprintf(&b, "Subject: %s\r\n", h(mail.Subject))
	b.WriteString("MIME-Version: 1.0\r\n")
	fmt.Fprintf(&b, "Content-Type: multipart/alternative; boundary=%q\r\n\r\n", boundary)
	for _, part := range []struct{ typ, body string }{{"text/plain", mail.Text}, {"text/html", mail.HTML}} {
		fmt.Fprintf(&b, "--%s\r\nContent-Type: %s; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n", boundary, part.typ)
		enc := base64.StdEncoding.EncodeToString([]byte(part.body))
		for len(enc) > 76 {
			b.WriteString(enc[:76] + "\r\n")
			enc = enc[76:]
		}
		b.WriteString(enc + "\r\n")
	}
	fmt.Fprintf(&b, "--%s--\r\n", boundary)
	return []byte(b.String())
}

func oneLine(s string) string {
	return strings.Join(strings.FieldsFunc(s, func(r rune) bool { return r == '\r' || r == '\n' }), " ")
}
