// arc — Leostryx Agent Remote Control Server & Stateless SSH Bridge (Protocol v1).
//
// Команды:
//   arc daemon                       Постоянный серверный контроллер (слушает $ARC_HOME/arc.sock)
//   arc bridge [--autostart]         Stateless SSH stdio bridge (для authorized_keys forced command)
//   arc rpc --stdio                  Совместимый синоним arc bridge --autostart
//   arc project list|add|remove ...  Административное управление реестром проектов
//   arc version                      Версия сервера и протокола
package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

func arcDir() string {
	if d := strings.TrimSpace(os.Getenv("ARC_HOME")); d != "" {
		return d
	}
	h, _ := os.UserHomeDir()
	return filepath.Join(h, ".arc")
}

func sockPath() string {
	if s := strings.TrimSpace(os.Getenv("ARC_SOCKET")); s != "" {
		return s
	}
	return filepath.Join(arcDir(), "arc.sock")
}

func main() {
	baseName := filepath.Base(os.Args[0])
	// Если вызван как симлинк forced-command leostryx-remote-v1 без аргументов — работаем как stateless bridge.
	if baseName == "leostryx-remote-v1" && len(os.Args) == 1 {
		if err := runBridge(true); err != nil {
			fmt.Fprintln(os.Stderr, "arc bridge:", err)
			os.Exit(1)
		}
		return
	}

	if len(os.Args) < 2 {
		printUsage()
		os.Exit(2)
	}

	switch os.Args[1] {
	case "daemon":
		if err := runDaemon(); err != nil {
			fmt.Fprintln(os.Stderr, "arc daemon:", err)
			os.Exit(1)
		}
	case "bridge":
		autostart := os.Getenv("ARC_BRIDGE_AUTOSTART") == "1"
		for _, arg := range os.Args[2:] {
			if arg == "--autostart" {
				autostart = true
			}
		}
		if err := runBridge(autostart); err != nil {
			fmt.Fprintln(os.Stderr, "arc bridge:", err)
			os.Exit(1)
		}
	case "rpc":
		if err := runBridge(true); err != nil {
			fmt.Fprintln(os.Stderr, "arc rpc:", err)
			os.Exit(1)
		}
	case "project":
		if err := runProjectCLI(os.Args[2:]); err != nil {
			fmt.Fprintln(os.Stderr, "arc project:", err)
			os.Exit(1)
		}
	case "version", "--version", "-v":
		fmt.Printf("arc %s (protocol %s)\n", ServerVersion, ProtocolVersion)
	default:
		printUsage()
		os.Exit(2)
	}
}

func printUsage() {
	fmt.Fprintln(os.Stderr, "usage: arc <daemon | bridge [--autostart] | rpc --stdio | project <list|add|remove> | version>")
}

// validateOriginalSSHCommand блокирует попытки выполнить SFTP, SCP или произвольный shell
// через ограниченный ключ SSH с forced command (п. 4.2, 5.4, A03 ТЗ).
func validateOriginalSSHCommand() error {
	orig := strings.TrimSpace(os.Getenv("SSH_ORIGINAL_COMMAND"))
	if orig == "" {
		return nil
	}
	switch orig {
	case "leostryx-remote-v1", "arc bridge", "arc bridge --autostart", "arc rpc --stdio":
		return nil
	default:
		return fmt.Errorf("forbidden SSH command %q: restricted key allows only Leostryx Remote Control RPC", orig)
	}
}

// runBridge — небольшой stateless-процесс, запускаемый SSH без PTY (п. 4.2 ТЗ).
// Принимает NDJSON JSON-RPC по stdin, пишет ТОЛЬКО протокол в stdout, диагностику — в stderr.
// Завершение bridge не останавливает ни контроллер, ни запущенных агентов (A20).
func runBridge(autostart bool) error {
	if err := validateOriginalSSHCommand(); err != nil {
		return err
	}

	conn, err := net.DialTimeout("unix", sockPath(), 1500*time.Millisecond)
	if err != nil {
		if !autostart {
			return fmt.Errorf("controller socket unavailable (%s): start arc.service or pass --autostart", sockPath())
		}
		if spawnErr := spawnDaemon(); spawnErr != nil {
			return spawnErr
		}
		for i := 0; i < 50; i++ {
			time.Sleep(100 * time.Millisecond)
			if conn, err = net.DialTimeout("unix", sockPath(), 500*time.Millisecond); err == nil {
				break
			}
		}
		if err != nil {
			return fmt.Errorf("controller failed to start on %s: %w", sockPath(), err)
		}
	}
	defer conn.Close()

	// stdin -> контроллер (с контролем размера фрейма MaxFrameBytes на входе bridge).
	go func() {
		reader := bufio.NewReaderSize(os.Stdin, 64*1024)
		for {
			line, oversized, rerr := readBoundedLine(reader, MaxFrameBytes)
			if oversized {
				// Передаём короткий маркер или пропускаем на сторону клиента ошибку, не переполняя буфер сокета.
				errResp, _ := json.Marshal(RPCResponse{
					JSONRPC: "2.0",
					ID:      json.RawMessage("null"),
					Error:   appErr(JSONRPCInvalidRequest, ErrCodeResourceLimit, "RPC frame exceeds maximum allowed size (1 MiB).", false),
				})
				_, _ = os.Stdout.Write(append(errResp, '\n'))
				continue
			}
			if len(line) > 0 {
				if _, werr := conn.Write(append(line, '\n')); werr != nil {
					break
				}
			}
			if rerr != nil {
				break
			}
		}
		if uc, ok := conn.(*net.UnixConn); ok {
			_ = uc.CloseWrite()
		}
	}()

	_, err = io.Copy(os.Stdout, conn)
	return err
}

func spawnDaemon() error {
	self, err := os.Executable()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(arcDir(), 0o700); err != nil {
		return err
	}
	logf, err := os.OpenFile(filepath.Join(arcDir(), "arcd.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	cmd := exec.Command(self, "daemon")
	cmd.Stdout, cmd.Stderr = logf, logf
	cmd.SysProcAttr = detachAttr()
	return cmd.Start()
}

func runProjectCLI(args []string) error {
	if len(args) == 0 {
		return fmt.Errorf("usage: arc project <list | add --id ID --name NAME --path DIR [--agents claude,codex] | remove --id ID>")
	}
	reg := NewProjectRegistry(projectsFilePath())
	switch args[0] {
	case "list":
		items := reg.ListForPrincipal("*", "")
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		return enc.Encode(items)

	case "add":
		fs := flag.NewFlagSet("project add", flag.ContinueOnError)
		id := fs.String("id", "", "Unique project ID")
		name := fs.String("name", "", "Display name")
		desc := fs.String("description", "", "Description")
		path := fs.String("path", "", "Absolute directory path")
		agents := fs.String("agents", "claude,codex", "Comma-separated agent IDs")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		var agList []string
		for _, item := range strings.Split(*agents, ",") {
			if s := strings.TrimSpace(item); s != "" {
				agList = append(agList, s)
			}
		}
		return reg.Upsert(ProjectConfig{
			ID:              *id,
			Name:            *name,
			Description:     *desc,
			Path:            *path,
			AvailableAgents: agList,
		})

	case "remove":
		fs := flag.NewFlagSet("project remove", flag.ContinueOnError)
		id := fs.String("id", "", "Project ID")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		if *id == "" {
			return fmt.Errorf("--id is required")
		}
		return reg.Remove(*id)

	default:
		return fmt.Errorf("unknown project subcommand %q", args[0])
	}
}
