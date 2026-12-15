package main

import (
	"flag"
	"fmt"
	"os"
)

func main() {
	checkOnly := flag.Bool("self-test", false, "Start embedded server, print URL, and exit immediately (for CI verification)")
	flag.Parse()

	url, shutdown, err := startLocalServer()
	if err != nil {
		fmt.Fprintf(os.Stderr, "ForeverForge failed to start local server: %v\n", err)
		os.Exit(1)
	}
	defer shutdown()

	if *checkOnly {
		fmt.Println(url)
		return
	}

	runDesktopApp(url)
}
