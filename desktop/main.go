package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"
)

func main() {
	checkOnly := flag.Bool("self-test", false, "Start embedded server, print URL, and exit immediately (for CI verification)")
	showVersion := flag.Bool("version", false, "Print ForeverForge version and exit")
	flag.Parse()

	if *showVersion {
		fmt.Println(AppVersion)
		return
	}

	cleanupPreviousBinary()

	url, shutdown, updater, err := startLocalServerWithUpdater(nil)
	if err != nil {
		fmt.Fprintf(os.Stderr, "ForeverForge failed to start local server: %v\n", err)
		os.Exit(1)
	}
	defer shutdown()

	if *checkOnly {
		fmt.Println(url)
		return
	}

	// Automatically check for new GitHub releases on startup when enabled
	if updater.Status().AutoCheck {
		go func() {
			time.Sleep(800 * time.Millisecond)
			ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
			defer cancel()
			updater.CheckForUpdate(ctx)
		}()
	}

	runDesktopApp(url)
}
