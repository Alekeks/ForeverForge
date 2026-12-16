//go:build !windows

package main

import "os/exec"

func hideCommandWindow(cmd *exec.Cmd) {
	// No console window attribute needed on non-Windows platforms.
}

func startDetachedExecutable(exePath string) error {
	cmd := exec.Command(exePath)
	return cmd.Start()
}
