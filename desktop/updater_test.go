package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestCompareSemver(t *testing.T) {
	cases := []struct {
		a, b string
		want int
	}{
		{"v1.3.0", "v1.2.0", 1},
		{"v1.10.0", "v1.2.9", 1},
		{"v1.3.0", "v1.3.0", 0},
		{"1.3.0", "v1.3.0", 0},
		{"v1.2.5", "v1.3.0", -1},
		{"v2.0.0-beta.1", "v1.9.9", 1},
	}
	for _, tc := range cases {
		if got := compareSemver(tc.a, tc.b); got != tc.want {
			t.Errorf("compareSemver(%q, %q) = %d, want %d", tc.a, tc.b, got, tc.want)
		}
	}
}

func TestUpdaterPrivateAuthAndFullSelfReplace(t *testing.T) {
	tmpDir := t.TempDir()
	fakeExe := filepath.Join(tmpDir, "ForeverForge.exe")
	origPayload := append([]byte("MZ"), bytes.Repeat([]byte("OLD"), 1024)...)
	if err := os.WriteFile(fakeExe, origPayload, 0o755); err != nil {
		t.Fatalf("write fakeExe: %v", err)
	}

	newPayload := append([]byte("MZ"), bytes.Repeat([]byte("NEW_RELEASE_1_9_0_"), 512)...)
	sum := sha256.Sum256(newPayload)
	newShaHex := hex.EncodeToString(sum[:])

	const requiredToken = "test-secret-pat-123"
	var mockServer *httptest.Server
	mockServer = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get("Authorization")
		if auth != "Bearer "+requiredToken {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"Not Found"}`))
			return
		}
		switch r.URL.Path {
		case "/repos/Alekeks/ForeverForge/releases/latest":
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"tag_name":     "v9.9.9",
				"name":         "ForeverForge v9.9.9",
				"body":         "- Auto-updater test release",
				"html_url":     "https://github.com/Alekeks/ForeverForge/releases/tag/v9.9.9",
				"published_at": "2026-12-16T00:00:00Z",
				"assets": []map[string]any{
					{
						"name":                 "ForeverForge.exe",
						"size":                 len(newPayload),
						"url":                  mockServer.URL + "/assets/101",
						"browser_download_url": mockServer.URL + "/assets/101",
					},
					{
						"name":                 "ForeverForge.exe.sha256",
						"size":                 len(newShaHex) + 20,
						"url":                  mockServer.URL + "/assets/102",
						"browser_download_url": mockServer.URL + "/assets/102",
					},
				},
			})
		case "/assets/101":
			w.Header().Set("Content-Type", "application/octet-stream")
			_, _ = w.Write(newPayload)
		case "/assets/102":
			w.Header().Set("Content-Type", "text/plain")
			_, _ = fmt.Fprintf(w, "%s  ForeverForge.exe\n", newShaHex)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockServer.Close()

	restarted := make(chan string, 1)
	exited := make(chan struct{}, 1)

	u := newUpdater(nil)
	u.apiBaseURL = mockServer.URL
	u.configPath = filepath.Join(tmpDir, "config.json")
	u.exePath = fakeExe
	u.ghTokenOnce = true // disable host gh CLI probing during unit test
	u.ghTokenVal = ""
	u.config.GitHubToken = ""
	u.onRestart = func(p string) error {
		restarted <- p
		return nil
	}
	u.onExit = func() {
		exited <- struct{}{}
	}

	// 1. Without token -> auth_required
	res1 := u.CheckForUpdate(context.Background())
	if res1.Status != "auth_required" {
		t.Fatalf("expected auth_required without token, got %q (%s)", res1.Status, res1.Message)
	}

	// 2. Save token via HTTP API & check -> update_available
	url, shutdown, _, err := startLocalServerWithUpdater(u)
	if err != nil {
		t.Fatalf("startLocalServerWithUpdater: %v", err)
	}
	defer shutdown()

	cfgBody := fmt.Sprintf(`{"githubToken":%q,"autoCheck":true}`, requiredToken)
	resp, err := http.Post(url+"api/updater/config", "application/json", strings.NewReader(cfgBody))
	if err != nil {
		t.Fatalf("POST /api/updater/config: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("POST /api/updater/config status = %d", resp.StatusCode)
	}
	var cfgResp struct {
		Ok     bool                  `json:"ok"`
		Status UpdaterStatusResponse `json:"status"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&cfgResp); err != nil {
		t.Fatalf("decode config response: %v", err)
	}
	if !cfgResp.Ok || cfgResp.Status.Check.Status != "update_available" || cfgResp.Status.Check.LatestVersion != "v9.9.9" {
		t.Fatalf("expected update_available v9.9.9, got %+v", cfgResp.Status.Check)
	}

	// 3. Trigger install -> downloads, verifies SHA-256, swaps exe, triggers restart + exit
	instResp, err := http.Post(url+"api/updater/install", "application/json", nil)
	if err != nil {
		t.Fatalf("POST /api/updater/install: %v", err)
	}
	instResp.Body.Close()
	if instResp.StatusCode != 200 {
		t.Fatalf("POST /api/updater/install status = %d", instResp.StatusCode)
	}

	select {
	case gotExe := <-restarted:
		if gotExe != fakeExe {
			t.Fatalf("restarted path = %q, want %q", gotExe, fakeExe)
		}
	case <-time.After(5 * time.Second):
		t.Fatalf("timed out waiting for self-update restart; progress=%+v", u.Status().Progress)
	}

	select {
	case <-exited:
	case <-time.After(2 * time.Second):
		t.Fatalf("timed out waiting for process exit hook")
	}

	// Verify new binary is now at fakeExe and old binary was backed up to fakeExe.old
	gotBytes, err := os.ReadFile(fakeExe)
	if err != nil {
		t.Fatalf("read replaced exe: %v", err)
	}
	if !bytes.Equal(gotBytes, newPayload) {
		t.Fatalf("replaced exe content mismatch")
	}
	oldBytes, err := os.ReadFile(fakeExe + ".old")
	if err != nil {
		t.Fatalf("read backup exe.old: %v", err)
	}
	if !bytes.Equal(oldBytes, origPayload) {
		t.Fatalf("backup exe.old content mismatch")
	}
}

func TestUpdaterAbortsOnBadChecksum(t *testing.T) {
	tmpDir := t.TempDir()
	fakeExe := filepath.Join(tmpDir, "ForeverForge.exe")
	origPayload := append([]byte("MZ"), bytes.Repeat([]byte("SAFE"), 512)...)
	if err := os.WriteFile(fakeExe, origPayload, 0o755); err != nil {
		t.Fatalf("write fakeExe: %v", err)
	}

	newPayload := append([]byte("MZ"), bytes.Repeat([]byte("TAMPERED"), 512)...)
	var mockServer *httptest.Server
	mockServer = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/repos/Alekeks/ForeverForge/releases/latest":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"tag_name": "v9.9.9",
				"assets": []map[string]any{
					{"name": "ForeverForge.exe", "size": len(newPayload), "url": mockServer.URL + "/bin"},
					{"name": "ForeverForge.exe.sha256", "size": 64, "url": mockServer.URL + "/sha"},
				},
			})
		case "/bin":
			_, _ = w.Write(newPayload)
		case "/sha":
			_, _ = w.Write([]byte("0000000000000000000000000000000000000000000000000000000000000000  ForeverForge.exe\n"))
		}
	}))
	defer mockServer.Close()

	u := newUpdater(nil)
	u.apiBaseURL = mockServer.URL
	u.configPath = filepath.Join(tmpDir, "config.json")
	u.exePath = fakeExe
	u.ghTokenOnce = true
	u.onRestart = func(string) error { t.Error("should not restart on bad checksum"); return nil }
	u.onExit = func() { t.Error("should not exit on bad checksum") }

	res := u.CheckForUpdate(context.Background())
	if res.Status != "update_available" {
		t.Fatalf("expected update_available, got %+v", res)
	}
	if err := u.StartInstall(); err != nil {
		t.Fatalf("StartInstall: %v", err)
	}

	deadline := time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		p := u.Status().Progress
		if !p.Active && p.Phase == "error" {
			if !strings.Contains(p.Message, "SHA-256") {
				t.Fatalf("expected SHA-256 error, got %q", p.Message)
			}
			// Original binary must remain intact
			got, _ := os.ReadFile(fakeExe)
			if !bytes.Equal(got, origPayload) {
				t.Fatalf("original executable was modified after bad checksum")
			}
			return
		}
		time.Sleep(30 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for checksum error; progress=%+v", u.Status().Progress)
}
