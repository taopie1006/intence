#!/usr/bin/env bash
# 给新装/升级的 Intence 版本目录重打 HouseScenery 定制。
# 由 shared/self-update.sh 在切版本前调用；也可手动执行。
#
# 用法:
#   bash apply-housescenery-customizations.sh [版本目录]
#   bash apply-housescenery-customizations.sh [版本目录] --check   # 只在临时副本上试跑并报告差异
#
# 说明: 本脚本由仓库 scripts/housescenery/ 同步到主机 shared/（见同目录 install.sh）。
# 锚点改动后务必先在临时副本 --check，再等下一次升级。
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
CHECK=0
D=""
for arg in "$@"; do
  case "$arg" in
    --check) CHECK=1 ;;
    *) D="$arg" ;;
  esac
done
D="${D:-/var/www/housescenery/Intence/current}"
[ -d "$D/public" ] || { echo "ERROR: $D/public 不存在" >&2; exit 1; }

# 站点清单属于站点数据，不进仓库；主机 shared/ 下有，仓库里没有时跳过
HS_MANIFEST="${HS_MANIFEST:-$HERE/housescenery.manifest.json}"

run_patches() {
  local target="$1"
  python3 "$HERE/apply-brand-patch.py" "$target"
  # 访客聚合（apply-visits-patch.py）已退役 2026-12-10：listVisits + server.mjs 的
  # await + lib/visit-filter.mjs 从 v0.6.11 起就是通用能力，补丁再跑只会往
  # d1store.mjs 顶上多插一行 import，并用自己那份旧 visit-filter.mjs 覆盖版本目录，
  # 结果是 0.6.15 启动即 SyntaxError 回滚。旧脚本留在 shared/backup/*.retired-*。
  # 快捷入口：分类/用户 -> 优惠活动/联盟
  python3 "$HERE/apply-quick-entry-patch.py" "$target"
  if [ -f "$HS_MANIFEST" ]; then
    mkdir -p "$target/manifests"
    cp -a "$HS_MANIFEST" "$target/public/manifest.json"
    cp -a "$HS_MANIFEST" "$target/manifests/housescenery.json"
    echo "[hs-customize] manifest 覆盖完成"
  else
    echo "[hs-customize] SKIP manifest（$HS_MANIFEST 不存在）"
  fi
}

if [ "$CHECK" = "1" ]; then
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  cp -a "$D/." "$tmp/"
  echo "[hs-customize] --check：在临时副本试跑，不动 $D"
  run_patches "$tmp"
  echo "---- 与现版本的差异 ----"
  changed=0
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    echo "  有差异: $line"
    changed=$((changed + 1))
  done < <(diff -rq "$D" "$tmp" 2>/dev/null | sed -n "s|^Files $D/\(.*\) and .* differ\$|\1|p; s|^Only in $tmp/\(.*\): \(.*\)\$|\1/\2（新增）|p")
  if [ "$changed" = "0" ]; then
    echo "  无差异（补丁已全部应用）"
  fi
  exit 0
fi

run_patches "$D"
echo "[hs-customize] $D done"
