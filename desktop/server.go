package main

import (
	"compress/gzip"
	"context"
	"embed"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"path"
	"strings"
	"time"
)

//go:embed all:assets
var embeddedAssets embed.FS

// startLocalServer launches a private loopback HTTP server (127.0.0.1:0)
// serving the embedded ForeverForge web application, pre-compressed data,
// and the local self-updater API (/api/updater/*).
func startLocalServer() (string, func(), error) {
	url, shutdown, _, err := startLocalServerWithUpdater(nil)
	return url, shutdown, err
}

func startLocalServerWithUpdater(customUpdater *Updater) (string, func(), *Updater, error) {
	subFS, err := fs.Sub(embeddedAssets, "assets")
	if err != nil {
		return "", nil, nil, err
	}

	var srv *http.Server
	shutdown := func() {
		if srv != nil {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			_ = srv.Shutdown(ctx)
		}
	}

	updater := customUpdater
	if updater == nil {
		updater = newUpdater(shutdown)
	}

	mux := http.NewServeMux()
	updater.RegisterRoutes(mux)

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		cleanPath := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
		if cleanPath == "" || cleanPath == "." {
			cleanPath = "index.html"
		}

		// Serve pre-gzipped JSON data transparently
		if strings.HasSuffix(cleanPath, ".json") {
			if gzFile, err := subFS.Open(cleanPath + ".gz"); err == nil {
				defer gzFile.Close()
				w.Header().Set("Content-Type", "application/json; charset=utf-8")
				w.Header().Set("Cache-Control", "public, max-age=3600")
				if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
					w.Header().Set("Content-Encoding", "gzip")
					_, _ = io.Copy(w, gzFile)
					return
				}
				gr, err := gzip.NewReader(gzFile)
				if err == nil {
					defer gr.Close()
					_, _ = io.Copy(w, gr)
					return
				}
			}
		}

		// Try direct embedded file, fallback to index.html for SPA routes
		f, err := subFS.Open(cleanPath)
		if err != nil {
			cleanPath = "index.html"
			f, err = subFS.Open(cleanPath)
			if err != nil {
				http.NotFound(w, r)
				return
			}
		}
		defer f.Close()

		ext := path.Ext(cleanPath)
		if ctype := mime.TypeByExtension(ext); ctype != "" {
			w.Header().Set("Content-Type", ctype)
		} else if ext == ".js" {
			w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
		} else if ext == ".css" {
			w.Header().Set("Content-Type", "text/css; charset=utf-8")
		} else if ext == ".html" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
		}
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = io.Copy(w, f)
	})

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", nil, nil, err
	}

	srv = &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		_ = srv.Serve(ln)
	}()

	url := "http://" + ln.Addr().String() + "/"
	return url, shutdown, updater, nil
}
