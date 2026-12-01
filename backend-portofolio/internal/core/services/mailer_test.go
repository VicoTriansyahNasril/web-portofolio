package services

import (
	"backend-portofolio/internal/core/ports"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestNewMailerChoice(t *testing.T) {
	if _, ok := NewMailer("re_key", "a@b.c", "h", "587", "u", "p").(*resendMailer); !ok {
		t.Error("RESEND_API_KEY should win")
	}
	if _, ok := NewMailer("", "", "h", "587", "u", "p").(*smtpMailer); !ok {
		t.Error("full SMTP config should give an SMTP mailer")
	}
	if NewMailer("", "", "h", "", "u", "p").Enabled() {
		t.Error("incomplete config should disable mail")
	}
}

func TestResendMailer(t *testing.T) {
	var got map[string]any
	var auth string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth = r.Header.Get("Authorization")
		_ = json.NewDecoder(r.Body).Decode(&got)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()
	m := &resendMailer{key: "re_123", from: "Portfolio <onboarding@resend.dev>", url: srv.URL, client: &http.Client{Timeout: time.Second}}
	err := m.Send(context.Background(), ports.Mail{To: "me@x.com", ReplyTo: "v@y.com", Subject: "S", Text: "t", HTML: "<p>h</p>"})
	if err != nil {
		t.Fatal(err)
	}
	if auth != "Bearer re_123" || got["reply_to"] != "v@y.com" || got["subject"] != "S" {
		t.Fatalf("auth %q, body %v", auth, got)
	}
}

func TestResendMailerError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		_, _ = w.Write([]byte(`{"message":"domain not verified"}`))
	}))
	defer srv.Close()
	m := &resendMailer{key: "k", from: "f", url: srv.URL, client: &http.Client{Timeout: time.Second}}
	err := m.Send(context.Background(), ports.Mail{To: "a@b.c"})
	if err == nil || !strings.Contains(err.Error(), "403") || !strings.Contains(err.Error(), "domain not verified") {
		t.Fatalf("want a 403 error with the reason, got %v", err)
	}
}

func TestBuildMIMENoHeaderInjection(t *testing.T) {
	msg := string(buildMIME("bot@x.com", ports.Mail{
		To: "me@x.com", ReplyTo: "v@y.com\r\nBcc: evil@z.com",
		Subject: "Pesan dari Budi\r\nBcc: evil@z.com", Text: "t", HTML: "h",
	}))
	headers := msg[:strings.Index(msg, "\r\n\r\n")]
	for _, line := range strings.Split(headers, "\r\n") {
		if strings.HasPrefix(line, "Bcc:") {
			t.Fatalf("injected header line %q in:\n%s", line, headers)
		}
	}
	if !strings.Contains(msg, "multipart/alternative") {
		t.Fatal("expected a multipart message")
	}
}
