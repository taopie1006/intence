#!/usr/bin/env python3
"""HouseScenery 定制：后台品牌文案与升级命令路径。

设计原则：锚点一律按「结构」匹配，不依赖具体文案或绝对路径。
旧版脚本把 '青松跨境B2C' / 'qingsong · 本地副本' 当锚点，app.js 拆成 ESM 模块、
默认文案中和成「示例站点」之后整段替换静默空转，所以这里改成按 DOM 结构与命令前缀替换。

用法: python3 apply-brand-patch.py <版本目录>
输出: 每条 HIT / SKIP / MISS，末尾一行汇总。MISS 只提示，不失败（失败会让升级回滚）。
"""
import os
import pathlib
import re
import sys

NAME = "HouseScenery"
PATH_TEXT = "housescenery \u00b7 \u5185\u5bb9\u4e0e\u8054\u76df\u7ba1\u7406"  # housescenery · 内容与联盟管理
# 只替换命令里的路径部分，--yes 及参数由原代码保留，避免出现 --yes --yes
SELF_UPDATE = "bash /var/www/housescenery/Intence/shared/self-update.sh"

d = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/var/www/housescenery/Intence/current")

# (名称, 文件, 正则, 目标文本构造函数)
OPS = [
    (
        "index.html \u9879\u76ee\u540d",
        "public/index.html",
        r'(<span class="project-name" id="project-name">)[^<]*(</span>)',
        lambda m: m.group(1) + NAME + m.group(2),
    ),
    (
        "index.html \u9879\u76ee\u8def\u5f84",
        "public/index.html",
        r'(<div class="project-path" id="project-path">)[^<]*(</div>)',
        lambda m: m.group(1) + PATH_TEXT + m.group(2),
    ),
    (
        "\u4e00\u952e\u5347\u7ea7\u547d\u4ee4\u8def\u5f84",
        "public/app.js",
        r"bash /var/www/[A-Za-z0-9_.\-]+/Intence/shared/self-update\.sh",
        lambda m: SELF_UPDATE,
    ),
]

stats = {"HIT": 0, "SKIP": 0, "MISS": 0}

for label, rel, pattern, build in OPS:
    p = d / rel
    if not p.exists():
        print("[brand] MISS  %s (%s)" % (label, rel))
        stats["MISS"] += 1
        continue
    s = p.read_text(encoding="utf-8")
    matches = list(re.finditer(pattern, s))
    if not matches:
        print("[brand] MISS  %s (%s \u627e\u4e0d\u5230\u951a\u70b9)" % (label, rel))
        stats["MISS"] += 1
        continue
    new_s = re.sub(pattern, build, s)
    if new_s == s:
        print("[brand] SKIP  %s (\u5df2\u662f\u76ee\u6807\u503c)" % label)
        stats["SKIP"] += 1
        continue
    tmp = str(p) + ".hs-tmp"
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        f.write(new_s)
    os.replace(tmp, p)
    os.chmod(p, 0o644)
    print("[brand] HIT   %s" % label)
    stats["HIT"] += 1

print("[brand] %d HIT / %d SKIP / %d MISS" % (stats["HIT"], stats["SKIP"], stats["MISS"]))
