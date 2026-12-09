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
  # D1 访客聚合：listVisits + server.mjs 的 await（原版 D1 store 没有访客接口）
  python3 "$HERE/apply-visits-patch.py" "$target"
  # 快捷入口：分类/用户 -> 优惠活动/联盟
  python3 "$HERE/apply-quick-entry-patch.py" "$target"
  # 前台会员 tab：用户页加「前台会员」（D1 users 只读）
  # 0.6.5 起由通用数据集面板接管，本行与下一个补丁在 0.6.5 上线后删除；
  # 现阶段保留，避免 install.sh 覆盖 shared/ 后旧版本重打补丁失败。
  python3 "$HERE/apply-members-patch.py" "$target"
  # 会员列表微调：首列加注册时间，收藏显示一条带图商品
  python3 "$HERE/apply-members-preview-patch.py" "$target"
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
