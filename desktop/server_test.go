package main

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestEmbeddedServerEndpoints(t *testing.T) {
	url, shutdown, err := startLocalServer()
	if err != nil {
		t.Fatalf("startLocalServer failed: %v", err)
	}
	defer shutdown()

	// 1. Index HTML
	resp, err := http.Get(url)
	if err != nil {
		t.Fatalf("GET / failed: %v", err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("GET / status = %d, want 200", resp.StatusCode)
	}
	if !strings.Contains(string(body), "ForeverForge") {
		t.Fatalf("GET / body missing ForeverForge title")
	}

	// 2. Items JSON (both gzipped and plain)
	req, _ := http.NewRequest("GET", url+"data/items.json", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	resp, err = (&http.Client{Transport: &http.Transport{DisableCompression: true}}).Do(req)
	if err != nil {
		t.Fatalf("GET /data/items.json failed: %v", err)
	}
	if resp.Header.Get("Content-Encoding") != "gzip" {
		t.Fatalf("expected gzip Content-Encoding, got %q", resp.Header.Get("Content-Encoding"))
	}
	gr, err := gzip.NewReader(resp.Body)
	if err != nil {
		t.Fatalf("gzip reader failed: %v", err)
	}
	var items []map[string]any
	if err := json.NewDecoder(gr).Decode(&items); err != nil {
		t.Fatalf("decode items.json failed: %v", err)
	}
	gr.Close()
	resp.Body.Close()
	if len(items) < 8000 {
		t.Fatalf("expected >= 8000 items, got %d", len(items))
	}

	// 3. Talents JSON (uncompressed fallback)
	req2, _ := http.NewRequest("GET", url+"data/talents.json", nil)
	req2.Header.Set("Accept-Encoding", "identity")
	resp2, err := (&http.Client{Transport: &http.Transport{DisableCompression: true}}).Do(req2)
	if err != nil {
		t.Fatalf("GET /data/talents.json failed: %v", err)
	}
	var talents map[string]any
	if err := json.NewDecoder(resp2.Body).Decode(&talents); err != nil {
		t.Fatalf("decode talents.json failed: %v", err)
	}
	resp2.Body.Close()
	if len(talents) != 9 {
		t.Fatalf("expected 9 classes in talents.json, got %d", len(talents))
	}
}
