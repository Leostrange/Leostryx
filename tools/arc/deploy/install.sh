#!/usr/bin/env bash
# Проверенный установщик серверного контроллера Leostryx Remote Control (arc) для Linux VPS (п. 5.5, 18 ТЗ).
# Поддерживает --dry-run, проверку SHA-256, systemd user service и безопасный --uninstall / --rollback.
set -euo pipefail

DRY_RUN=0
ACTION="install"
BIN_SRC=""
EXPECTED_SHA256=""
PREFIX_BIN="${HOME}/.local/bin"
SYSTEMD_USER_DIR="${HOME}/.config/systemd/user"
ARC_HOME_DIR="${ARC_HOME:-${HOME}/.arc}"

usage() {
  cat <<'EOF'
Usage:
  bash install.sh --binary ./arc-linux-amd64 [--sha256 <hex>] [--dry-run]
  bash install.sh --rollback [--dry-run]
  bash install.sh --uninstall [--dry-run]
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --binary) BIN_SRC="$2"; shift 2 ;;
    --sha256) EXPECTED_SHA256="$2"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --rollback) ACTION="rollback"; shift ;;
    --uninstall) ACTION="uninstall"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage; exit 2 ;;
  esac
done

run() {
  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[dry-run] $*"
  else
    "$@"
  fi
}

if [[ "$ACTION" == "uninstall" ]]; then
  echo "Stopping arc user service (without killing external CLI sessions)..."
  if command -v systemctl >/dev/null 2>&1; then
    run systemctl --user disable --now leostryx-arc.service || true
  fi
  run rm -f "${SYSTEMD_USER_DIR}/leostryx-arc.service"
  run rm -f "${PREFIX_BIN}/arc" "${PREFIX_BIN}/leostryx-remote-v1"
  echo "Uninstalled binaries and unit. Session metadata in ${ARC_HOME_DIR} preserved."
  exit 0
fi

if [[ "$ACTION" == "rollback" ]]; then
  if [[ ! -f "${PREFIX_BIN}/arc.prev" ]]; then
    echo "No backup binary found at ${PREFIX_BIN}/arc.prev" >&2
    exit 1
  fi
  run cp -f "${PREFIX_BIN}/arc.prev" "${PREFIX_BIN}/arc"
  run chmod 0755 "${PREFIX_BIN}/arc"
  if command -v systemctl >/dev/null 2>&1; then
    run systemctl --user restart leostryx-arc.service || true
  fi
  echo "Rolled back arc binary to previous version."
  exit 0
fi

if [[ -z "$BIN_SRC" || ! -f "$BIN_SRC" ]]; then
  echo "--binary <path> pointing to built arc binary is required" >&2
  exit 2
fi

if [[ -n "$EXPECTED_SHA256" ]]; then
  ACTUAL_SHA256=$(sha256sum "$BIN_SRC" | awk '{print $1}')
  if [[ "$ACTUAL_SHA256" != "$EXPECTED_SHA256" ]]; then
    echo "SHA-256 mismatch! Expected ${EXPECTED_SHA256}, got ${ACTUAL_SHA256}" >&2
    exit 1
  fi
  echo "SHA-256 verified: ${ACTUAL_SHA256}"
fi

run mkdir -p "$PREFIX_BIN" "$SYSTEMD_USER_DIR" "$ARC_HOME_DIR"
run chmod 0700 "$ARC_HOME_DIR"

if [[ -f "${PREFIX_BIN}/arc" ]]; then
  run cp -f "${PREFIX_BIN}/arc" "${PREFIX_BIN}/arc.prev"
fi

run install -m 0755 "$BIN_SRC" "${PREFIX_BIN}/arc"
run ln -sfn "${PREFIX_BIN}/arc" "${PREFIX_BIN}/leostryx-remote-v1"

UNIT_CONTENT="[Unit]
Description=Leostryx Agent Remote Control Controller (arc)
After=network.target

[Service]
Type=simple
ExecStart=${PREFIX_BIN}/arc daemon
Restart=on-failure
RestartSec=2
Environment=ARC_HOME=${ARC_HOME_DIR}
KillMode=process
NoNewPrivileges=yes
UMask=0077

[Install]
WantedBy=default.target
"

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[dry-run] write ${SYSTEMD_USER_DIR}/leostryx-arc.service"
else
  printf '%s' "$UNIT_CONTENT" > "${SYSTEMD_USER_DIR}/leostryx-arc.service"
fi

if command -v systemctl >/dev/null 2>&1; then
  run systemctl --user daemon-reload || true
  run systemctl --user enable --now leostryx-arc.service || true
fi

echo "Installation complete."
echo "Next steps:"
echo "  1. Register projects: ${PREFIX_BIN}/arc project add --id myproj --name 'My Project' --path /path/to/repo"
echo "  2. Add restricted mobile key to ~/.ssh/authorized_keys:"
echo "     restrict,command=\"${PREFIX_BIN}/arc bridge --autostart\" <PUBLIC_KEY_FROM_LEOSTRYX>"
