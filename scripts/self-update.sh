#!/usr/bin/env bash
# Intence 自升级（只在主机执行，root 运行）
#
# 用法：
#   bash self-update.sh --auto           # 供 cron 调用：仅当 shared/updates.json 的 autoUpdate=true 才升级
#   bash self-update.sh --yes 0.5.8      # 手动升级到指定版本（tag 可带 v 前缀）
#   bash self-update.sh --check          # 只看有没有新版本，不动任何文件
#
# cron 示例（每天 04:30，只有开关打开才真正动手）：
#   30 4 * * * root bash /var/www/qingsongb2c/Intence/shared/self-update.sh --auto >> /var/log/intence-self-update.log 2>&1
#
# 安全边界：只替换 Intence 程序文件（releases/<ver> + current 软链 + 服务重启）。
# 绝不碰 /var/www/qingsongb2c/data/（store.json、文章、代码）、html/、server/。
# 升级前备份 store.json；健康检查不过就回滚到上一版。
set -euo pipefail

BASE="${INTENCE_HOME:-/var/www/qingsongb2c/Intence}"
SHARED="$BASE/shared"
SETTINGS="$SHARED/updates.json"
REPO="${INTENCE_REPO:-taopie1006/intence}"
UNIT="${INTENCE_UNIT:-intence@qingsongb2c}"
SOCK="${INTENCE_SOCK:-/run/intence-qingsongb2c/backend.sock}"
DATA_STORE="${INTENCE_STORE:-/var/www/qingsongb2c/data/store.json}"
LOG_PREFIX="[intence-self-update]"

log() { echo "$LOG_PREFIX $*"; }
die() { echo "$LOG_PREFIX ERROR: $*" >&2; exit 1; }

AUTO=0; FORCE=0; CHECK=0; TARGET=""
for arg in "$@"; do
  case "$arg" in
    --auto) AUTO=1 ;;
    --yes) FORCE=1 ;;
    --check) CHECK=1 ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) TARGET="$arg" ;;
  esac
done

[ -d "$BASE/releases" ] || die "找不到 $BASE/releases，检查 INTENCE_HOME"
[ -L "$BASE/current" ] || die "$BASE/current 不是版本软链，不支持自动升级"

# 自动模式：开关默认关闭，文件不存在也当作关闭
if [ "$AUTO" = "1" ]; then
  [ -f "$SETTINGS" ] || { log "没有 $SETTINGS，自动更新关闭"; exit 0; }
  enabled="$(node -e 'try{process.stdout.write(String(require(process.argv[1]).autoUpdate===true))}catch{process.stdout.write("false")}' "$SETTINGS")"
  [ "$enabled" = "true" ] || { log "autoUpdate=false，跳过"; exit 0; }
fi

# 令牌只从环境或 shared/.env 读，不回显、不写日志
TOKEN="${INTENCE_UPDATE_TOKEN:-${GITHUB_TOKEN:-}}"
if [ -z "$TOKEN" ] && [ -f "$SHARED/.env" ]; then
  TOKEN="$(sed -n 's/^[[:space:]]*GITHUB_TOKEN[[:space:]]*=[[:space:]]*//p' "$SHARED/.env" | head -n 1 | tr -d '\r')"
  TOKEN="${TOKEN%\"}"; TOKEN="${TOKEN#\"}"
fi
[ -n "$TOKEN" ] || die "缺少 GITHUB_TOKEN（请写在 $SHARED/.env）"

API="https://api.github.com/repos/$REPO/releases/latest"
resp="$(curl -fsS -m 20 -H "Authorization: Bearer $TOKEN" -H 'Accept: application/vnd.github+json' -H 'X-GitHub-Api-Version: 2022-11-28' "$API")" || die "查询 GitHub Release 失败"
tag="$(printf '%s' "$resp" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).tag_name||""))}catch{}})')"
[ -n "$tag" ] || die "Release 里没有 tag_name"
[ -n "$TARGET" ] && tag="$TARGET"
ver="${tag#v}"

cur="$(basename "$(readlink "$BASE/current")")"
if [ "$CHECK" = "1" ]; then
  if [ "$ver" = "$cur" ]; then log "已是最新版 $ver"; else log "有新版本：$cur -> $ver"; fi
  exit 0
fi
if [ "$FORCE" != "1" ] && [ "$ver" = "$cur" ]; then log "已是最新版 $ver"; exit 0; fi

# 只升不降：除非 --yes 指定目标，否则拒绝装比 current 旧的版本
if [ "$FORCE" != "1" ]; then
  newer="$(node -e '
    const c=s=>String(s||"").replace(/^v/,"").split(/[-+]/)[0].split(".").map(x=>parseInt(x,10)||0);
    const a=c(process.argv[1]),b=c(process.argv[2]);
    for(let i=0;i<Math.max(a.length,b.length);i++){if((a[i]||0)>(b[i]||0)){console.log("1");process.exit(0)}if((a[i]||0)<(b[i]||0)){console.log("0");process.exit(0)}}
    console.log("0");' "$ver" "$cur")"
  [ "$newer" = "1" ] || die "Release $ver 不比当前 $cur 新，拒绝降级"
fi

DST="$BASE/releases/$ver"
[ -e "$DST" ] && die "$DST 已存在，不覆盖"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fsSL -m 120 -H "Authorization: Bearer $TOKEN" -H 'Accept: application/vnd.github+json' \
  "https://api.github.com/repos/$REPO/tarball/refs/tags/$tag" -o "$TMP/src.tar.gz" || die "下载 $tag 失败"
mkdir -p "$DST"
tar -xzf "$TMP/src.tar.gz" -C "$DST" --strip-components=1 || die "解压失败"

# 权限坑：新版本目录必须 2755 root:nogroup，intence 用户要能 chdir，否则 systemd 200/CHDIR 回滚
chown -R root:nogroup "$DST"
find "$DST" -type d -exec chmod 2755 {} +
find "$DST" -type f -exec chmod 644 {} +
chmod 2755 "$DST"
ln -s ../../shared/projects.local.json "$DST/projects.local.json"

# 备份数据后原子切版本（只备份，不改数据）
[ -f "$DATA_STORE" ] && cp -a "$DATA_STORE" "$SHARED/backup/store-$(date +%Y%m%d-%H%M%S).json"
ln -sfn "releases/$ver" "$BASE/current.tmp"
mv -Tf "$BASE/current.tmp" "$BASE/current"
systemctl restart "$UNIT"

# 健康检查：服务活着 + socket 上的版本号对得上，否则回滚
sleep 3
ok=1
[ "$(systemctl is-active "$UNIT" || true)" = "active" ] || ok=0
got="$(curl -fsS -m 10 --unix-socket "$SOCK" http://localhost/api/session 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).version||""))}catch{}})')" || ok=0
[ "$got" = "$ver" ] || ok=0

if [ "$ok" != "1" ]; then
  log "健康检查失败，回滚到 $cur"
  ln -sfn "releases/$cur" "$BASE/current.tmp"
  mv -Tf "$BASE/current.tmp" "$BASE/current"
  systemctl restart "$UNIT" || true
  die "升级失败，已回滚到 $cur"
fi

# 旧版本不自动删除：回滚需要它，清理由人工确认后做
log "升级完成：$cur -> $ver"
