//go:build !windows

package cli

import (
	"errors"
	"os"
	"os/exec"
	"os/signal"
	"strings"
	"syscall"
)

// echoOff stops the terminal showing what is typed, with stty, and returns the
// function that puts it back. An interrupt puts it back too, so Ctrl-C at the
// prompt doesn't leave a terminal that shows nothing.
func echoOff() (restore func(), err error) {
	stty := func(args ...string) ([]byte, error) {
		cmd := exec.Command("stty", args...)
		cmd.Stdin = os.Stdin
		return cmd.Output()
	}
	saved, err := stty("-g")
	if err != nil {
		return nil, errors.New("cannot hide the password (is stty installed?); set TM_PASSWORD or pipe it in")
	}
	state := strings.TrimSpace(string(saved))
	if _, err := stty("-echo"); err != nil {
		return nil, err
	}
	done := make(chan struct{})
	interrupts := make(chan os.Signal, 1)
	signal.Notify(interrupts, os.Interrupt, syscall.SIGTERM)
	go func() {
		select {
		case <-interrupts:
			_, _ = stty(state)
			os.Exit(130)
		case <-done:
		}
	}()
	return func() {
		signal.Stop(interrupts)
		close(done)
		_, _ = stty(state)
	}, nil
}
