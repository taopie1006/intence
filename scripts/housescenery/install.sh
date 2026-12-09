#!/usr/bin/env bash
# 把仓库里的 HouseScenery 定制补丁同步到主机 shared/。可重复执行，覆盖前自动备份。
# 用法: bash scripts/housescenery/install.sh [站点根，默认 /var/www/housescenery]
# 注意: 只同步补丁脚本，不碰该站点的 housescenery.manifest.json / projects.local.json / .env。
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
SITE="${1:-/var/www/housescenery}"
DST="$SITE/Intence/shared"
[ -d "$DST" ] || { echo "ERROR: $DST 不存在" >&2; exit 1; }

FILES=(
  apply-housescenery-customizations.sh
  apply-brand-patch.py
  apply-quick-entry-patch.py
  apply-visits-patch.py
  apply-members-patch.py
  apply-members-preview-patch.py
)

ts="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$DST/backup"
for f in "${FILES[@]}"; do
  [ -f "$SRC/$f" ] || { echo "ERROR: 仓库缺少 $f" >&2; exit 1; }
  if [ -f "$DST/$f" ]; then cp -a "$DST/$f" "$DST/backup/$f.bak-$ts"; fi
  cp -a "$SRC/$f" "$DST/$f"
done

# 访客统计应用层清洗规则：补丁脚本 import 它，必须和补丁一起进 shared/
FILTER_SRC="$(cd "$SRC/../../lib" && pwd)/visit-filter.mjs"
FILTER_DST="$DST/visit-filter.mjs"
[ -f "$FILTER_SRC" ] || { echo "ERROR: 仓库缺少 lib/visit-filter.mjs" >&2; exit 1; }
if [ -f "$FILTER_DST" ]; then cp -a "$FILTER_DST" "$DST/backup/visit-filter.mjs.bak-$ts"; fi
cp -a "$FILTER_SRC" "$FILTER_DST"
chown root:nogroup "$DST"/apply-housescenery-customizations.sh "$DST"/apply-*.py "$FILTER_DST"
chmod 755 "$DST"/apply-housescenery-customizations.sh
chmod 644 "$DST"/apply-*.py "$FILTER_DST"

echo "[hs-install] 已同步到 $DST"
echo "[hs-install] 旧版备份: $DST/backup/*.bak-$ts"
echo "[hs-install] 验证: bash $DST/apply-housescenery-customizations.sh --check"
