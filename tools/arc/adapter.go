package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

type ModelDTO struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Description string   `json:"description,omitempty"`
	IsDefault   bool     `json:"isDefault,omitempty"`
	Efforts     []string `json:"efforts,omitempty"`
}

type AgentInfoDTO struct {
	ID           string            `json:"id"`
	Name         string            `json:"name"`
	Available    bool              `json:"available"`
	Version      string            `json:"version,omitempty"`
	Capabilities AgentCapabilities `json:"capabilities"`
}

// SavedNativeSession описывает найденную на диске или в app-server внешнюю/сохранённую сессию CLI-агента (п. 8 ТЗ).
type SavedNativeSession struct {
	NativeID    string
	AgentID     string
	Title       string
	LastSummary string
	CreatedAt   string
	UpdatedAt   string
	IsExternal  bool // true, если прямо сейчас открыта внешним процессом вне контроллера
}

// SessionCallbacks связывает запущенный процесс адаптера с контроллером сессии.
type SessionCallbacks struct {
	OnNativeID  func(nativeID string)
	Emit        func(evType string, payload map[string]any) SessionEvent
	OnApproval  func(req *ApprovalItem)
	CancelAppr  func(nativeReqID string)
	OnTurnDone  func(turnID, finalStatus, errMsg string)
	OnProcExit  func(err error)
}

// AgentProcess — живой или управляемый адаптером экземпляр сессии агента.
type AgentProcess interface {
	StartTurn(turnID, text, modelID string) error
	SteerTurn(turnID, text string) error
	InterruptTurn(turnID string) error
	RespondApproval(ap *ApprovalItem, decision string) error
	Close() error
}

// Adapter — единый внутренний контракт адаптера агента (п. 4.4 ТЗ).
type Adapter interface {
	ID() string
	Name() string
	Info() AgentInfoDTO
	Capabilities() AgentCapabilities
	ListModels(projectPath string) ([]ModelDTO, *RPCError)
	DiscoverSavedSessions(projectPath string) []SavedNativeSession
	Spawn(projectPath, nativeID, modelID string, cb SessionCallbacks) (AgentProcess, error)
}

func resolveAgentBinary(agentID, defaultBin string) (string, bool) {
	envKey := "ARC_" + strings.ToUpper(agentID) + "_BIN"
	if custom := strings.TrimSpace(os.Getenv(envKey)); custom != "" {
		if p, err := exec.LookPath(custom); err == nil {
			return p, true
		}
		if st, err := os.Stat(custom); err == nil && !st.IsDir() {
			return custom, true
		}
		return custom, false
	}
	if p, err := exec.LookPath(defaultBin); err == nil {
		return p, true
	}
	// Проверяем стандартные пользовательские пути на Linux VPS (~/.local/bin, ~/.npm-global/bin).
	if home, err := os.UserHomeDir(); err == nil && home != "" {
		for _, sub := range []string{".local/bin", ".npm-global/bin", ".cargo/bin", "bin"} {
			cand := filepath.Join(home, sub, defaultBin)
			if st, err := os.Stat(cand); err == nil && !st.IsDir() && st.Mode()&0o111 != 0 {
				return cand, true
			}
		}
	}
	return defaultBin, false
}

func cleanAgentEnv() []string {
	var out []string
	for _, kv := range os.Environ() {
		// Удаляем CLAUDECODE, чтобы дочерний claude не считал себя вложенным вызовом (п. 2.1 исследования SDK).
		if strings.HasPrefix(kv, "CLAUDECODE=") {
			continue
		}
		out = append(out, kv)
	}
	return out
}

// isNativeSessionHeldExternally проверяет /proc на Linux: запущен ли сторонний процесс CLI с этим nativeID,
// чтобы не дублировать внешнюю активную сессию (п. 8 ТЗ, A10).
func isNativeSessionHeldExternally(nativeID string, managedPIDs map[int]bool) bool {
	if nativeID == "" {
		return false
	}
	entries, err := os.ReadDir("/proc")
	if err != nil {
		return false
	}
	selfPID := os.Getpid()
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		var pid int
		for _, ch := range e.Name() {
			if ch < '0' || ch > '9' {
				pid = -1
				break
			}
			pid = pid*10 + int(ch-'0')
		}
		if pid <= 1 || pid == selfPID || managedPIDs[pid] {
			continue
		}
		cmdline, err := os.ReadFile(filepath.Join("/proc", e.Name(), "cmdline"))
		if err != nil || len(cmdline) == 0 {
			continue
		}
		s := string(cmdline)
		if (strings.Contains(s, "claude") || strings.Contains(s, "codex")) && strings.Contains(s, nativeID) {
			return true
		}
	}
	return false
}
