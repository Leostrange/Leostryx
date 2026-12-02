# arc — Leostryx Agent Remote Control Server (Protocol v1)

Серверный контроллер и stateless SSH-мост для нативного режима **Leostryx Remote Control**.
Телефон подключается по SSH без PTY (включая `authorized_keys` forced command) и обменивается с постоянным демоном сообщениями NDJSON JSON-RPC 2.0.

## Архитектура и команды

| Команда | Назначение |
| --- | --- |
| `arc daemon` | Постоянный контроллер (systemd): управляет реестром проектов, сессиями Claude Code и Codex App Server, очередями, журналом событий и подтверждениями (`$ARC_HOME/arc.sock`) |
| `arc bridge [--autostart]` | Stateless SSH stdio bridge без PTY: проксирует NDJSON между `stdin`/`stdout` и контроллером, проверяет `SSH_ORIGINAL_COMMAND` и размер фреймов (`<= 1 MiB`) |
| `arc project list\|add\|remove` | Административное управление реестром разрешённых проектов (`$ARC_HOME/projects.json`) |
| `arc version` | Версия контроллера и протокола (`1.0`) |

## Сборка

```bash
# Статическая сборка под Linux VPS (x86_64 и ARM64):
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o arc-linux-amd64 .
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o arc-linux-arm64 .
```

## Ограниченный SSH-ключ (`authorized_keys`)

```text
restrict,command="/usr/local/bin/arc bridge" ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... leostryx-mobile
```

Опция `restrict` в OpenSSH запрещает PTY, port/X11/agent forwarding и `~/.ssh/rc`, а `arc bridge` дополнительно блокирует любые попытки `scp`/`sftp`/shell в `SSH_ORIGINAL_COMMAND`.

## Протокол Remote Control v1

Транспорт: NDJSON JSON-RPC 2.0 поверх SSH stdio без PTY (макс. `1 MiB` на строку).
Поддерживаются все методы контракта v1:
- `initialize`, `health.get`
- `projects.list`, `projects.get`
- `agents.list`, `models.list`
- `sessions.list`, `sessions.get`, `sessions.create`, `sessions.resume`, `sessions.subscribe`, `sessions.unsubscribe`, `sessions.archive`
- `messages.list`
- `turns.start`, `turns.enqueue`, `turns.steer`, `turns.interrupt`
- `approvals.list`, `approvals.respond`
- `operations.get`

События приходят уведомлениями `session.event` с монотонным `seq`:
`session.updated`, `turn.queued`, `turn.started`, `message.started`, `message.delta`, `message.completed`, `tool.started`, `tool.progress`, `tool.completed`, `approval.requested`, `approval.resolved`, `usage.updated`, `diff.summary`, `turn.completed`, `turn.failed`, `turn.interrupted`, `history.gap`.

## Адаптеры агентов

- **Claude Code (`claude`)**: постоянный двусторонний поток `--output-format stream-json --verbose --input-format stream-json --permission-prompt-tool stdio --include-partial-messages`, промпты передаются строго через `stdin`, поддержка интерактивных `can_use_tool` approvals, стриминга дельт и обнаружения сохранённых сессий в `~/.claude/projects/`.
- **Codex (`codex`)**: официальный клиентский протокол `codex app-server` (`initialize`, `model/list`, `thread/list`, `thread/start`, `thread/resume`, `turn/start`, `turn/steer`, `turn/interrupt`, `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`).

<!-- EN -->
# arc — Leostryx Agent Remote Control Server (Protocol v1)

Persistent server controller and stateless SSH bridge for **Leostryx Remote Control**.
The Android app connects over SSH stdio without a PTY (including `authorized_keys` forced commands) and exchanges NDJSON JSON-RPC 2.0 frames with the daemon.

## Commands

| Command | Purpose |
| --- | --- |
| `arc daemon` | Persistent controller (systemd): manages the project registry, Claude Code and Codex App Server sessions, turn queues, event store and approvals (`$ARC_HOME/arc.sock`) |
| `arc bridge [--autostart]` | Stateless SSH stdio bridge without PTY: proxies NDJSON between `stdin`/`stdout` and the controller, enforces `SSH_ORIGINAL_COMMAND` policy and `1 MiB` frame limits |
| `arc project list\|add\|remove` | Admin CLI for the allowed project registry (`$ARC_HOME/projects.json`) |
| `arc version` | Controller and protocol version (`1.0`) |

## Build

```bash
# Static cross-builds for Linux VPS (x86_64 and ARM64):
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o arc-linux-amd64 .
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o arc-linux-arm64 .
```

## Restricted SSH Key (`authorized_keys`)

```text
restrict,command="/usr/local/bin/arc bridge" ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... leostryx-mobile
```

OpenSSH `restrict` disables PTY allocation, port/X11/agent forwarding and user rc execution, while `arc bridge` rejects any `scp`/`sftp`/shell `SSH_ORIGINAL_COMMAND`.

## Remote Control Protocol v1

Transport: NDJSON JSON-RPC 2.0 over SSH stdio without PTY (`1 MiB` max frame).
Implements the full v1 method contract:
- `initialize`, `health.get`
- `projects.list`, `projects.get`
- `agents.list`, `models.list`
- `sessions.list`, `sessions.get`, `sessions.create`, `sessions.resume`, `sessions.subscribe`, `sessions.unsubscribe`, `sessions.archive`
- `messages.list`
- `turns.start`, `turns.enqueue`, `turns.steer`, `turns.interrupt`
- `approvals.list`, `approvals.respond`
- `operations.get`

Live events stream via `session.event` notifications with monotonic `seq`:
`session.updated`, `turn.queued`, `turn.started`, `message.started`, `message.delta`, `message.completed`, `tool.started`, `tool.progress`, `tool.completed`, `approval.requested`, `approval.resolved`, `usage.updated`, `diff.summary`, `turn.completed`, `turn.failed`, `turn.interrupted`, `history.gap`.

## Agent Adapters

- **Claude Code (`claude`)**: persistent bidirectional `--output-format stream-json --verbose --input-format stream-json --permission-prompt-tool stdio --include-partial-messages` stream, stdin-only prompts, native `can_use_tool` approvals, token delta streaming and `~/.claude/projects/` saved session discovery.
- **Codex (`codex`)**: official `codex app-server` client protocol (`initialize`, `model/list`, `thread/list`, `thread/start`, `thread/resume`, `turn/start`, `turn/steer`, `turn/interrupt`, `item/commandExecution/requestApproval`, `item/fileChange/requestApproval`).
<!-- /EN -->
