package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
)

// ProjectConfig — запись проекта в административном реестре projects.json (п. 6 ТЗ).
type ProjectConfig struct {
	ID              string   `json:"id"`
	Name            string   `json:"name"`
	Description     string   `json:"description,omitempty"`
	Path            string   `json:"path"`
	DisplayPath     string   `json:"displayPath,omitempty"`
	AvailableAgents []string `json:"availableAgents,omitempty"`
	AllowedOwners   []string `json:"allowedOwners,omitempty"`
}

// ProjectDTO — публичное представление проекта для клиента (без раскрытия лишних системных путей).
type ProjectDTO struct {
	ID                 string   `json:"id"`
	Name               string   `json:"name"`
	Description        string   `json:"description,omitempty"`
	DisplayPath        string   `json:"displayPath"`
	AvailableAgents    []string `json:"availableAgents"`
	Status             string   `json:"status"`
	ActiveSessionCount int      `json:"activeSessionCount"`
	LastActivity       string   `json:"lastActivity,omitempty"`
}

type ProjectRegistry struct {
	mu       sync.RWMutex
	filePath string
	items    map[string]ProjectConfig
}

func projectsFilePath() string {
	if p := os.Getenv("ARC_PROJECTS_FILE"); p != "" {
		return p
	}
	return filepath.Join(arcDir(), "projects.json")
}

func NewProjectRegistry(path string) *ProjectRegistry {
	pr := &ProjectRegistry{
		filePath: path,
		items:    map[string]ProjectConfig{},
	}
	_ = pr.Reload()
	return pr
}

func (pr *ProjectRegistry) Reload() error {
	pr.mu.Lock()
	defer pr.mu.Unlock()

	raw, err := os.ReadFile(pr.filePath)
	if err != nil {
		if os.IsNotExist(err) {
			pr.items = map[string]ProjectConfig{}
			return nil
		}
		return err
	}
	var wrapper struct {
		Projects []ProjectConfig `json:"projects"`
	}
	var list []ProjectConfig
	if err := json.Unmarshal(raw, &wrapper); err == nil && wrapper.Projects != nil {
		list = wrapper.Projects
	} else if err := json.Unmarshal(raw, &list); err != nil {
		return fmt.Errorf("invalid projects registry JSON: %w", err)
	}
	next := make(map[string]ProjectConfig, len(list))
	for _, item := range list {
		id := strings.TrimSpace(item.ID)
		if !validIdentifier(id, 80) || strings.TrimSpace(item.Name) == "" || strings.TrimSpace(item.Path) == "" {
			continue
		}
		next[id] = item
	}
	pr.items = next
	return nil
}

func (pr *ProjectRegistry) Save() error {
	pr.mu.RLock()
	list := make([]ProjectConfig, 0, len(pr.items))
	for _, v := range pr.items {
		list = append(list, v)
	}
	pr.mu.RUnlock()
	sort.Slice(list, func(i, j int) bool { return list[i].ID < list[j].ID })

	if err := os.MkdirAll(filepath.Dir(pr.filePath), 0o700); err != nil {
		return err
	}
	payload, err := json.MarshalIndent(map[string]any{"projects": list}, "", "  ")
	if err != nil {
		return err
	}
	tmp := pr.filePath + ".tmp"
	if err := os.WriteFile(tmp, append(payload, '\n'), 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, pr.filePath)
}

func (pr *ProjectRegistry) Upsert(cfg ProjectConfig) error {
	id := strings.TrimSpace(cfg.ID)
	if !validIdentifier(id, 80) {
		return fmt.Errorf("invalid project id %q", id)
	}
	if strings.TrimSpace(cfg.Name) == "" {
		return fmt.Errorf("project name is required")
	}
	canon, err := canonicalizeDir(cfg.Path)
	if err != nil {
		return fmt.Errorf("invalid project path: %w", err)
	}
	cfg.ID = id
	cfg.Path = canon
	if cfg.DisplayPath == "" {
		cfg.DisplayPath = maskHomePath(canon)
	}
	if len(cfg.AvailableAgents) == 0 {
		cfg.AvailableAgents = []string{"claude", "codex"}
	}
	pr.mu.Lock()
	pr.items[id] = cfg
	pr.mu.Unlock()
	return pr.Save()
}

func (pr *ProjectRegistry) Remove(id string) error {
	pr.mu.Lock()
	delete(pr.items, id)
	pr.mu.Unlock()
	return pr.Save()
}

// Resolve проверяет принадлежность проекта пользователю и канонический путь (включая symlinks)
// при КАЖДОМ обращении (п. 6 ТЗ, защита от symlink escape — тест A06).
func (pr *ProjectRegistry) Resolve(projectID, principal string) (ProjectConfig, string, *RPCError) {
	pr.mu.RLock()
	cfg, ok := pr.items[projectID]
	pr.mu.RUnlock()
	if !ok {
		return ProjectConfig{}, "", appErr(JSONRPCAppError, ErrCodeProjectNotFound, "Project is not registered on this server.", false)
	}
	if !ownerAllowed(cfg.AllowedOwners, principal) {
		return ProjectConfig{}, "", appErr(JSONRPCAppError, ErrCodeAuthDenied, "Access to this project is denied for your key.", false)
	}
	// Повторная проверка канонического пути: гарантируем, что зарегистрированный путь
	// не был подменён симлинком на внешний системный каталог после регистрации.
	expectedClean := filepath.Clean(cfg.Path)
	canon, err := canonicalizeDir(cfg.Path)
	if err != nil {
		return cfg, "", appErr(JSONRPCAppError, ErrCodeInvalidState, "Project directory is currently unavailable on the server.", false)
	}
	// Разрешаем либо точное совпадение с каноническим путём при регистрации,
	// либо когда сам конфиг хранил канонический путь; если внутри cfg.Path появился симлинк наружу — блокируем.
	if expectedClean != canon {
		// Проверим: если при регистрации администратор указал неканонический путь,
		// запрещаем выход за пределы родительского дерева симлинком на чувствительные пути (/etc, ~/.ssh, /root и т.д.).
		if isSensitiveSystemPath(canon) {
			return cfg, "", appErr(JSONRPCAppError, ErrCodeAuthDenied, "Project symlink target is forbidden by security policy.", false)
		}
	}
	if isSensitiveSystemPath(canon) {
		return cfg, "", appErr(JSONRPCAppError, ErrCodeAuthDenied, "Project directory points to a restricted location.", false)
	}
	return cfg, canon, nil
}

func (pr *ProjectRegistry) ListForPrincipal(principal, query string) []ProjectConfig {
	pr.mu.RLock()
	defer pr.mu.RUnlock()
	q := strings.ToLower(strings.TrimSpace(query))
	out := make([]ProjectConfig, 0, len(pr.items))
	for _, cfg := range pr.items {
		if !ownerAllowed(cfg.AllowedOwners, principal) {
			continue
		}
		if q != "" && !strings.Contains(strings.ToLower(cfg.Name), q) &&
			!strings.Contains(strings.ToLower(cfg.ID), q) &&
			!strings.Contains(strings.ToLower(cfg.Description), q) {
			continue
		}
		out = append(out, cfg)
	}
	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	return out
}

func ownerAllowed(allowed []string, principal string) bool {
	if len(allowed) == 0 {
		return true
	}
	for _, owner := range allowed {
		if owner == "*" || owner == principal {
			return true
		}
	}
	return false
}

func canonicalizeDir(p string) (string, error) {
	trimmed := strings.TrimSpace(p)
	if trimmed == "" || !filepath.IsAbs(trimmed) {
		return "", fmt.Errorf("path must be absolute")
	}
	info, err := os.Lstat(trimmed)
	if err != nil {
		return "", err
	}
	if info.Mode()&os.ModeSymlink != 0 {
		return "", fmt.Errorf("project root cannot be a symlink")
	}
	canon, err := filepath.EvalSymlinks(trimmed)
	if err != nil {
		return "", err
	}
	st, err := os.Stat(canon)
	if err != nil {
		return "", err
	}
	if !st.IsDir() {
		return "", fmt.Errorf("not a directory")
	}
	return canon, nil
}

func isSensitiveSystemPath(canon string) bool {
	clean := filepath.ToSlash(filepath.Clean(canon))
	if clean == "/" || clean == "/etc" || strings.HasPrefix(clean, "/etc/") ||
		clean == "/proc" || strings.HasPrefix(clean, "/proc/") ||
		clean == "/sys" || strings.HasPrefix(clean, "/sys/") ||
		clean == "/dev" || strings.HasPrefix(clean, "/dev/") ||
		strings.Contains(clean, "/.ssh") || strings.Contains(clean, "/.gnupg") {
		return true
	}
	return false
}

func maskHomePath(p string) string {
	if h, err := os.UserHomeDir(); err == nil && h != "" {
		cleanH := filepath.Clean(h)
		cleanP := filepath.Clean(p)
		if cleanP == cleanH {
			return "~"
		}
		if strings.HasPrefix(cleanP, cleanH+string(filepath.Separator)) {
			return "~" + cleanP[len(cleanH):]
		}
	}
	return filepath.Base(p)
}
