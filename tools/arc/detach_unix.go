package main

import "syscall"

// detachAttr отвязывает демон от сессии SSH, чтобы он пережил разрыв связи.
func detachAttr() *syscall.SysProcAttr { return &syscall.SysProcAttr{Setsid: true} }
