#!/usr/bin/env bash
# Intence 一键升级执行器（root 运行，由 systemd path 单元触发）
#
# 链路：后台点「立即升级」→ 写 shared/update-request.json
#       → intence-update-request@<站点>.path 监听到文件被改写
#       → intence-update@<站点>.service 以 root 跑本脚本
#       → 校验请求 → shared/self-update.sh --yes vX → 结果写 shared/update-status.json
#
# 为什么这样绕：后台进程以非 root 运行，写不了 releases/、切不了 current、restart 不了自己的单元；
# 自己重启还会把正在处理的请求杀掉。所以后台只投递请求，root 侧执行、回写状态，前端轮询。
#
# 安全边界：只接受「比当前新」的语义化版本号；令牌与下载由 self-update.sh 负责；
# 升级失败由 self-update.sh 内置健康检查回滚，本脚本只如实回写状态。
set -euo pipefail

SHARED="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASE="$(dirname "$SHARED")"
REQ="$SHARED/update-request.json"
ST="$SHARED/update-status.json"
SELF_UPDATE="$SHARED/self-update.sh"
LOG="$(mktemp -t intence-update-XXXXXX.log)"
STARTED=""
trap 'rm -f "$LOG"' EXIT

NODE="$(command -v node || echo /usr/local/bin/node)"
log() { echo "[intence-update-request] $*"; }

# 同一实例同时只允许一个升级进程（flock 缺失时退化为无锁，主机上都有）
if command -v flock >/dev/null 2>&1; then
  exec 9>"$BASE/.update-request.lock"
  flock -n 9 || { log "已有升级在进行，跳过"; exit 0; }
fi

[ -f "$REQ" ] || { log "没有升级请求，退出"; exit 0; }
[ -x "$SELF_UPDATE" ] || [ -f "$SELF_UPDATE" ] || { log "缺少 $SELF_UPDATE"; exit 1; }

read_req() {
  "$NODE" -e '
    const fs = require("fs");
    let j = {};
    try { j = JSON.parse(fs.readFileSync(process.argv[1], "utf8")); } catch { j = {}; }
    process.stdout.write(String(j.id || "") + "\t" + String(j.target || ""));
  ' "$REQ"
}
IFS=$'\t' read -r REQID TARGET_RAW <<<"$(read_req)"

# 安装时预建的占位请求（id 为空）不是真请求：静默退出，不写状态、不动文件，
# 文件要一直留着，PathModified 才能在下一次改写时重新触发。
[ -n "$REQID" ] || { log "占位请求，忽略"; exit 0; }

TARGET="$(printf '%s' "$TARGET_RAW" | sed 's/^v//')"
CUR="$(basename "$(readlink "$BASE/current" 2>/dev/null || echo none)")"

write_status() {
  # $1=state $2=from $3=to $4=error
  STATE="$1" FROM="$2" TO="$3" ERRMSG="$4" REQID="$REQID" TARGET="v$TARGET" ST="$ST" LOG="$LOG" STARTED="$STARTED" \
  "$NODE" -e '
    const fs = require("fs");
    const e = process.env;
    let log = "";
    try { log = fs.readFileSync(e.LOG, "utf8"); } catch {}
    if (log.length > 6000) log = log.slice(-6000);
    const out = {
      id: e.REQID, target: e.TARGET, state: e.STATE,
      from: e.FROM, to: e.TO, startedAt: e.STARTED, finishedAt: new Date().toISOString(),
    };
    if (e.ERRMSG) out.error = e.ERRMSG;
    out.log = log;
    const tmp = e.ST + "." + process.pid + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(out, null, 2) + "\n");
    fs.chmodSync(tmp, 0o644);
    fs.renameSync(tmp, e.ST);
  '
}

STARTED="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

deny() {
  log "拒绝：$1"
  write_status failed "$CUR" "$TARGET" "$1"
  exit 0
}

# 请求编号只允许安全字符（后台生成的 base36 + 随机串）
[[ "$REQID" =~ ^[A-Za-z0-9][A-Za-z0-9-]{5,63}$ ]] || deny "请求编号不合法"
# 目标必须是语义化版本，别把任意参数喂给 self-update.sh
[[ "$TARGET" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || deny "版本号不合法：$TARGET_RAW"

NEWER="$("$NODE" -e '
  const p = (s) => String(s || "").replace(/^v/i, "").split(/[-+]/)[0].split(".").map((x) => parseInt(x, 10) || 0);
  const a = p(process.argv[1]), b = p(process.argv[2]);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) > (b[i] || 0)) { console.log("1"); process.exit(0); }
    if ((a[i] || 0) < (b[i] || 0)) { console.log("0"); process.exit(0); }
  }
  console.log("0");
' "$TARGET" "$CUR")"
[ "$NEWER" = "1" ] || deny "v$TARGET 不比当前 v$CUR 新，拒绝升级（一键通道不支持降级，降级请手工执行）"

log "开始升级 v$CUR -> v$TARGET（请求 $REQID）"
write_status running "$CUR" "$TARGET" ""

rc=0
bash "$SELF_UPDATE" --yes "v$TARGET" >"$LOG" 2>&1 || rc=$?

NOW="$(basename "$(readlink "$BASE/current" 2>/dev/null || echo none)")"
if [ "$rc" = "0" ] && [ "$NOW" = "$TARGET" ]; then
  write_status success "$CUR" "$NOW" ""
  log "升级完成：v$CUR -> v$NOW"
else
  if [ "$rc" = "0" ]; then
    write_status failed "$CUR" "$NOW" "脚本返回成功但 current 仍指向 v$NOW（未切到目标版本）"
  else
    write_status failed "$CUR" "$NOW" "self-update.sh 返回 $rc，已按内置健康检查回滚"
  fi
  log "升级失败（rc=$rc，current=v$NOW），详见 $LOG"
  exit 0
fi

# 请求文件保留：内容是最后一次请求，PathModified 靠改写它再次触发
exit 0
