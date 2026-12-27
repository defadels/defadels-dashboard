#!/bin/sh
# Dashboard sebagai layanan launchd: menyala saat login dan hidup lagi kalau mati.
#   sh scripts/layanan.sh pasang | ulang | status | lepas
set -e
LABEL=com.defadels.dashboard
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/defadels-dashboard.log"
DIR=$(cd "$(dirname "$0")/.." && pwd)
DOMAIN="gui/$(id -u)"

case "$1" in
pasang)
  NODE=/opt/homebrew/bin/node
  [ -x "$NODE" ] || NODE=$(command -v node)
  HERMES=$(command -v "$HOME/.local/bin/hermes" || command -v hermes) || { echo "Perintah hermes tidak ditemukan; layanan tidak dipasang."; exit 1; }
  HERMES_DIR=$(dirname "$HERMES")
  mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$DIR/server.js</string></array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>$HERMES_DIR:$(dirname "$NODE"):/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
EOF
  plutil -lint "$PLIST"
  launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
  launchctl bootstrap "$DOMAIN" "$PLIST"
  echo "Terpasang. Alamat: http://127.0.0.1:4317  Log: $LOG" ;;
ulang)
  launchctl kickstart -k "$DOMAIN/$LABEL"
  echo "Dinyalakan ulang." ;;
status)
  launchctl print "$DOMAIN/$LABEL" 2>/dev/null | grep -E "state =|pid =|last exit code" || echo "Layanan tidak terpasang."
  tail -n 5 "$LOG" 2>/dev/null || true ;;
lepas)
  launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  echo "Layanan dilepas." ;;
*)
  echo "Pakai: sh scripts/layanan.sh pasang|ulang|status|lepas"; exit 1 ;;
esac
