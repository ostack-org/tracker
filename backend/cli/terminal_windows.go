//go:build windows

package cli

import (
	"os"
	"syscall"
	"unsafe"
)

const enableEchoInput = 0x0004

// echoOff stops the console showing what is typed and returns the function
// that puts it back.
func echoOff() (restore func(), err error) {
	kernel := syscall.NewLazyDLL("kernel32.dll")
	get, set := kernel.NewProc("GetConsoleMode"), kernel.NewProc("SetConsoleMode")
	handle := os.Stdin.Fd()
	var mode uint32
	if r, _, err := get.Call(handle, uintptr(unsafe.Pointer(&mode))); r == 0 {
		return nil, err
	}
	if r, _, err := set.Call(handle, uintptr(mode&^enableEchoInput)); r == 0 {
		return nil, err
	}
	return func() { _, _, _ = set.Call(handle, uintptr(mode)) }, nil
}
