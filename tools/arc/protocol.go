package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	ProtocolVersion = "1.0"
	ProtocolMajor   = 1
	ProtocolMinor   = 0
	ServerVersion   = "1.0.0"

	// MaxFrameBytes — жёсткий лимит одной NDJSON-строки транспорта (1 MiB, п. 10.1 ТЗ).
	MaxFrameBytes = 1 << 20
	// MaxPromptChars — лимит длины пользовательского сообщения.
	MaxPromptChars = 32000
	// MaxSubscriptionsPerClient — лимит одновременных подписок одного клиента.
	MaxSubscriptionsPerClient = 16
	// MaxMemoryEventsPerSession — окно событий в RAM для быстрого replay; более ранние читаются с диска.
	MaxMemoryEventsPerSession = 2000
)

// Стабильные коды ошибок протокола Remote Control v1 (п. 10.5 ТЗ).
const (
	ErrCodeAuthDenied            = "AUTH_DENIED"
	ErrCodeProjectNotFound       = "PROJECT_NOT_FOUND"
	ErrCodeCapabilityUnsupported = "CAPABILITY_UNSUPPORTED"
	ErrCodeSessionBusy           = "SESSION_BUSY"
	ErrCodeSessionNotFound       = "SESSION_NOT_FOUND"
	ErrCodeTurnNotFound          = "TURN_NOT_FOUND"
	ErrCodeInvalidState          = "INVALID_STATE"
	ErrCodeInvalidParams         = "INVALID_PARAMS"
	ErrCodeApprovalExpired       = "APPROVAL_EXPIRED"
	ErrCodeRateLimited           = "RATE_LIMITED"
	ErrCodeResourceLimit         = "RESOURCE_LIMIT"
	ErrCodeProviderAuthRequired  = "PROVIDER_AUTH_REQUIRED"
	ErrCodeAgentUnavailable      = "AGENT_UNAVAILABLE"
	ErrCodeProtocolIncompatible  = "PROTOCOL_INCOMPATIBLE"
	ErrCodeHistoryGap            = "HISTORY_GAP"
	ErrCodeOperationConflict     = "OPERATION_CONFLICT"
	ErrCodeStorageFull           = "STORAGE_FULL"
	ErrCodeInternal              = "INTERNAL_ERROR"
)

// JSON-RPC стандартные числовые коды.
const (
	JSONRPCParseError     = -32700
	JSONRPCInvalidRequest = -32600
	JSONRPCMethodNotFound = -32601
	JSONRPCInvalidParams  = -32602
	JSONRPCInternalError  = -32603
	JSONRPCAppError       = -32000
)

type RPCRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type RPCResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *RPCError       `json:"error,omitempty"`
}

type RPCNotification struct {
	JSONRPC string `json:"jsonrpc"`
	Method  string `json:"method"`
	Params  any    `json:"params"`
}

type RPCError struct {
	Code    int          `json:"code"`
	Message string       `json:"message"`
	Data    RPCErrorData `json:"data"`
}

type RPCErrorData struct {
	Code          string `json:"code"`
	Retryable     bool   `json:"retryable"`
	CorrelationID string `json:"correlationId"`
	RetryAfterMs  int64  `json:"retryAfterMs,omitempty"`
}

func newID(prefix string) string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	if prefix == "" {
		return hex.EncodeToString(b)
	}
	return prefix + "-" + hex.EncodeToString(b)
}

func appErr(rpcCode int, stableCode, safeMsg string, retryable bool) *RPCError {
	return &RPCError{
		Code:    rpcCode,
		Message: redactSecrets(safeMsg),
		Data: RPCErrorData{
			Code:          stableCode,
			Retryable:     retryable,
			CorrelationID: newID("corr"),
		},
	}
}

func parseMajorMinor(ver string) (int, int, bool) {
	parts := strings.Split(strings.TrimSpace(ver), ".")
	if len(parts) < 2 || len(parts) > 3 {
		return 0, 0, false
	}
	maj, err1 := strconv.Atoi(parts[0])
	min, err2 := strconv.Atoi(parts[1])
	if err1 != nil || err2 != nil || maj < 0 || min < 0 {
		return 0, 0, false
	}
	return maj, min, true
}

// Нормализованные типы событий сессии (п. 10.4 ТЗ).
const (
	EvSessionUpdated    = "session.updated"
	EvTurnQueued        = "turn.queued"
	EvTurnStarted       = "turn.started"
	EvMessageStarted    = "message.started"
	EvMessageDelta      = "message.delta"
	EvMessageCompleted  = "message.completed"
	EvToolStarted       = "tool.started"
	EvToolProgress      = "tool.progress"
	EvToolCompleted     = "tool.completed"
	EvApprovalRequested = "approval.requested"
	EvApprovalResolved  = "approval.resolved"
	EvUsageUpdated      = "usage.updated"
	EvTurnCompleted     = "turn.completed"
	EvTurnFailed        = "turn.failed"
	EvTurnInterrupted   = "turn.interrupted"
	EvHistoryGap        = "history.gap"
	EvDiffSummary       = "diff.summary"
)

type SessionEvent struct {
	SessionID string         `json:"sessionId"`
	Seq       int64          `json:"seq"`
	EventID   string         `json:"eventId"`
	Type      string         `json:"type"`
	Timestamp string         `json:"timestamp"`
	Payload   map[string]any `json:"payload"`
}

func nowISO() string {
	return time.Now().UTC().Format(time.RFC3339Nano)
}

// Состояния сессии (п. 8 ТЗ).
const (
	SessionIdle        = "idle"
	SessionActive      = "active"
	SessionArchived    = "archived"
	SessionUnavailable = "unavailable"
	SessionUnknown     = "unknown"
)

// Типы сессий (п. 8 ТЗ).
const (
	SessionTypeManagedActive  = "managed_active"
	SessionTypeManagedIdle    = "managed_idle"
	SessionTypeSavedResumable = "saved_resumable"
	SessionTypeExternalActive = "external_active"
	SessionTypeArchived       = "archived"
	SessionTypeUnavailable    = "unavailable"
)

// Состояния turn (п. 8 ТЗ).
const (
	TurnQueued             = "queued"
	TurnRunning            = "running"
	TurnWaitingForInput    = "waiting_for_input"
	TurnWaitingForApproval = "waiting_for_approval"
	TurnCompleted          = "completed"
	TurnFailed             = "failed"
	TurnCancelled          = "cancelled"
	TurnInterrupted        = "interrupted"
	TurnUnknown            = "unknown"
)

type AgentCapabilities struct {
	Create          bool `json:"create"`
	Resume          bool `json:"resume"`
	LiveAttach      bool `json:"liveAttach"`
	Streaming       bool `json:"streaming"`
	Interrupt       bool `json:"interrupt"`
	Approvals       bool `json:"approvals"`
	Queue           bool `json:"queue"`
	Steer           bool `json:"steer"`
	ModelSelect     bool `json:"modelSelect"`
	DynamicModelSet bool `json:"dynamicModelSet"`
}

type ServerCapabilities struct {
	Sessions        bool `json:"sessions"`
	EventReplay     bool `json:"eventReplay"`
	MessageHistory  bool `json:"messageHistory"`
	Approvals       bool `json:"approvals"`
	TurnQueue       bool `json:"turnQueue"`
	Idempotency     bool `json:"idempotency"`
	ProjectRegistry bool `json:"projectRegistry"`
}

// Редакция очевидных секретов в технических логах и сообщениях об ошибках (п. 12 ТЗ, A25).
var secretPatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)(bearer\s+)[A-Za-z0-9._~+/=-]{12,}`),
	regexp.MustCompile(`\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}\b`),
	regexp.MustCompile(`\bgh[pousr]_[A-Za-z0-9_]{20,}\b`),
	regexp.MustCompile(`\bAIza[0-9A-Za-z_-]{30,}\b`),
	regexp.MustCompile(`(?i)\b((?:api[_-]?key|token|secret|password|authorization)\s*[:=]\s*["']?)[^\s"',;]{8,}`),
}

func redactSecrets(in string) string {
	if in == "" {
		return ""
	}
	out := in
	for _, re := range secretPatterns {
		if re.NumSubexp() >= 1 {
			out = re.ReplaceAllString(out, "${1}[REDACTED]")
		} else {
			out = re.ReplaceAllString(out, "[REDACTED]")
		}
	}
	return out
}

func validIdentifier(s string, maxLen int) bool {
	if s == "" || len(s) > maxLen {
		return false
	}
	for _, r := range s {
		if !((r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '_' || r == '.' || r == ':' || r == '/') {
			return false
		}
	}
	return true
}

func truncateUTF8(s string, maxRunes int) string {
	r := []rune(s)
	if len(r) <= maxRunes {
		return s
	}
	return fmt.Sprintf("%s…", string(r[:maxRunes]))
}
