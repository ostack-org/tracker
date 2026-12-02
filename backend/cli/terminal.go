package cli

import (
	"bufio"
	"os"
	"strings"
)

// isTerminal reports whether f is a person's terminal rather than a pipe or a
// file.
func isTerminal(f *os.File) bool {
	info, err := f.Stat()
	return err == nil && info.Mode()&os.ModeCharDevice != 0
}

// readHidden reads a line from the terminal without showing it, through the
// platform's way of switching echo off (see terminal_unix.go and
// terminal_windows.go).
func readHidden(in *bufio.Reader) (string, error) {
	restore, err := echoOff()
	if err != nil {
		return "", err
	}
	defer restore()
	line, err := in.ReadString('\n')
	if err != nil && line == "" {
		return "", err
	}
	return strings.TrimRight(line, "\r\n"), nil
}
