#!/bin/sh
# Run Tool Master as a service that starts with the computer (systemd).
# Run it from where you want the app to stay:  sudo ./scripts/install-linux.sh
set -eu
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
APP=$(cd "$(dirname "$0")/.." && pwd)
RUN_AS=${SUDO_USER:-root}
NODE=$(command -v node) || { echo "Node.js is not installed. Install version 24 or newer." >&2; exit 1; }
"$NODE" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)' ||
  { echo "Node.js 24 or newer is needed; found $("$NODE" --version)." >&2; exit 1; }
cat > /etc/systemd/system/toolmaster.service <<UNIT
[Unit]
Description=Tool Master shop tool registry
After=network-online.target
Wants=network-online.target

[Service]
User=$RUN_AS
WorkingDirectory=$APP
ExecStart="$NODE" "$APP/toolmaster.js" start
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable toolmaster
systemctl restart toolmaster
echo "Installed. Open http://$(hostname -I 2>/dev/null | awk '{print $1}'):8420"
echo "Status: systemctl status toolmaster    Log: journalctl -u toolmaster"
