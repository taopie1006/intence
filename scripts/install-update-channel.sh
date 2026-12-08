#!/usr/bin/env bash
# 安装「一键升级通道」（root 执行一次；可重复执行，升级版本不会覆盖 shared/）
#
# 做什么：
#   1) 把 apply-update-request.sh 放到 <站点>/Intence/shared/（属 root，后台只读）
#   2) 预建 update-request.json（属运行用户、可写）与 update-status.json（属 root，后台只读）
#   3) 装 systemd 模板单元：intence-update@.service（oneshot，root）
#                         intence-update-request@.path（PathModified 监听请求文件）
#   4) enable --now 该站点的 path 单元
#
# 用法：
#   bash scripts/install-update-channel.sh <站点目录名> [运行用户]
#   例：bash scripts/install-update-channel.sh qingsongb2c intence
#       bash scripts/install-update-channel.sh housescenery intence
#
# 注意：实例名要用 /var/www 下的目录名（小写），跟后台服务单元 intence@<站名> 的大小写无关。
set -euo pipefail

SITE="${1:-}"
RUN_USER="${2:-intence}"
if [ -z "$SITE" ]; then
  echo "用法: $0 <站点目录名> [运行用户]" >&2
  exit 1
fi
[ "$(id -u)" = "0" ] || { echo "ERROR: 需要 root 执行" >&2; exit 1; }

BASE="/var/www/$SITE/Intence"
SHARED="$BASE/shared"
[ -d "$SHARED" ] || { echo "ERROR: $SHARED 不存在" >&2; exit 1; }
[ -f "$SHARED/self-update.sh" ] || { echo "ERROR: 缺少 $SHARED/self-update.sh" >&2; exit 1; }
id "$RUN_USER" >/dev/null 2>&1 || { echo "ERROR: 用户 $RUN_USER 不存在" >&2; exit 1; }

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$HERE/apply-update-request.sh"
[ -f "$SRC" ] || SRC="/var/www/$SITE/Intence/current/scripts/apply-update-request.sh"
[ -f "$SRC" ] || { echo "ERROR: 找不到 apply-update-request.sh（先升级到含该脚本的版本）" >&2; exit 1; }

echo "[install-update-channel] 站点=$SITE 用户=$RUN_USER 目录=$BASE"

# 1) 执行器：root 所有，后台只读
install -o root -g root -m 755 "$SRC" "$SHARED/apply-update-request.sh"

# 2) 请求文件：属运行用户；空 id 是占位，PathModified 靠改写触发
if [ ! -f "$SHARED/update-request.json" ]; then
  printf '{\n  "id": "",\n  "target": ""\n}\n' > "$SHARED/update-request.json"
fi
chown "$RUN_USER":nogroup "$SHARED/update-request.json"
chmod 664 "$SHARED/update-request.json"

# 3) 状态文件：root 写、后台只读
[ -f "$SHARED/update-status.json" ] || printf '{}\n' > "$SHARED/update-status.json"
chown root:nogroup "$SHARED/update-status.json"
chmod 644 "$SHARED/update-status.json"

# 4) systemd 单元
cat > /etc/systemd/system/intence-update@.service <<'UNIT'
[Unit]
Description=Intence upgrade request (%i)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=root
ExecStart=/var/www/%i/Intence/shared/apply-update-request.sh
TimeoutStartSec=20min
Nice=5
UNIT

cat > /etc/systemd/system/intence-update-request@.path <<'UNIT'
[Unit]
Description=Watch Intence upgrade request (%i)

[Path]
PathModified=/var/www/%i/Intence/shared/update-request.json
Unit=intence-update@%i.service

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable --now "intence-update-request@$SITE.path" >/dev/null 2>&1 || {
  echo "ERROR: 启动 intence-update-request@$SITE.path 失败" >&2
  systemctl status "intence-update-request@$SITE.path" --no-pager -l | tail -20 >&2
  exit 1
}

echo "[install-update-channel] 完成："
systemctl is-enabled "intence-update-request@$SITE.path" 2>/dev/null || true
systemctl is-active "intence-update-request@$SITE.path" 2>/dev/null || true
ls -l "$SHARED/update-request.json" "$SHARED/update-status.json" "$SHARED/apply-update-request.sh"
