//go:build windows

package main

import (
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"syscall"

	"github.com/jchv/go-webview2"
)

func runDesktopApp(url string) {
	// Store WebView2 cache in %LOCALAPPDATA%\ForeverForge\WebView2 so the .exe
	// works cleanly from any directory (Desktop, Downloads, Program Files, USB).
	dataDir := ""
	if localAppData := os.Getenv("LOCALAPPDATA"); localAppData != "" {
		dataDir = filepath.Join(localAppData, "ForeverForge", "WebView2")
		_ = os.MkdirAll(dataDir, 0o755)
	}

	w := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     false,
		AutoFocus: true,
		DataPath:  dataDir,
		WindowOptions: webview2.WindowOptions{
			Title:  "ForeverForge — World of Warcraft: Forever Gear Path & Talent Architect",
			Width:  1380,
			Height: 900,
			IconId: 1,
			Center: true,
		},
	})

	if w == nil {
		// Graceful fallback if Microsoft Edge WebView2 Runtime is unavailable:
		// open in the user's default browser and keep serving locally.
		_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
		sig := make(chan os.Signal, 1)
		signal.Notify(sig, os.Interrupt, syscall.SIGTERM)
		<-sig
		return
	}
	defer w.Destroy()

	w.SetSize(1380, 900, webview2.HintNone)
	w.Navigate(url)
	w.Run()
}
