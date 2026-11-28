package visitor

import "testing"

func TestHashPrefersBrowserID(t *testing.T) {
	id := "3f1c2b9e-1111-4a2b-9c3d-000000000001"
	a := Hash(id, "1.1.1.1", "UA-a")
	b := Hash(id, "2.2.2.2", "UA-b")
	if a != b {
		t.Fatal("same browser id on another network must be the same visitor")
	}
	if Hash("", "1.1.1.1", "UA") == Hash("", "1.1.1.1", "UA2") {
		t.Fatal("fallback must depend on the user agent")
	}
	if Hash("bad id!", "1.1.1.1", "UA") != Hash("", "1.1.1.1", "UA") {
		t.Fatal("an invalid id must fall back to ip+ua")
	}
}

func TestCleanPath(t *testing.T) {
	for p, ok := range map[string]bool{
		"/": true, "/journal/x": true, "/skills": true,
		"": false, "journal": false, "//evil.com": false, "/a\nb": false,
		"https://x.y": false,
	} {
		if _, got := CleanPath(p); got != ok {
			t.Errorf("CleanPath(%q) = %v, want %v", p, got, ok)
		}
	}
}

func TestDevice(t *testing.T) {
	cases := map[string]string{
		"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Version/17.0 Mobile Safari/604.1": "Mobile · Safari",
		"Mozilla/5.0 (Macintosh) AppleWebKit Chrome/120.0 Safari/537.36":                        "Desktop · Chrome",
		"Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/121.0":                            "Desktop · Firefox",
	}
	for ua, want := range cases {
		if got := Device(ua); got != want {
			t.Errorf("Device(%q) = %q, want %q", ua, got, want)
		}
	}
}
