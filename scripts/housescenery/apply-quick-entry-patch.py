#!/usr/bin/env python3
"""HouseScenery 定制：把概览「快捷入口」的分类/用户换成优惠活动/联盟。

两件事分开：
1. 按钮映射在 public/app.js（快捷入口数组）。
2. 按钮文案 on i18n 字典 —— app.js 拆分后文案搬到了 public/i18n/index.js，
   旧版脚本只打 app.js，导致映射换了但字典没有 deals/affiliate，
   按钮会直接显示 "deals" / "affiliate"。这里两个文件都试，命中哪个改哪个。

用法: python3 apply-quick-entry-patch.py <版本目录>
输出: 每条 HIT / SKIP / MISS，末尾一行汇总。MISS 只提示，不失败。
"""
import os
import pathlib
import sys

d = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/var/www/housescenery/Intence/current")

MAP_OLD = "['content-taxonomy', 'taxonomy'], ['config-site', 'siteInfo'], ['system-users', 'users'],"
MAP_NEW = "['content-deals', 'deals'], ['config-site', 'siteInfo'], ['content-affiliate', 'affiliate'],"

LABEL_ZH_OLD = "articles: '\u6587\u7ae0', pages: '\u9875\u9762', media: '\u5a92\u4f53\u5e93', taxonomy: '\u5206\u7c7b', users: '\u7528\u6237',"
LABEL_ZH_NEW = LABEL_ZH_OLD + " deals: '\u4f18\u60e0\u6d3b\u52a8', affiliate: '\u8054\u76df',"

LABEL_EN_OLD = "articles: 'Articles', pages: 'Pages', media: 'Media', taxonomy: 'Taxonomy', users: 'Users',"
LABEL_EN_NEW = LABEL_EN_OLD + " deals: 'Deals', affiliate: 'Affiliate',"

# 文案文件按新→旧顺序找：拆分后是 i18n/index.js，旧版本仍在 app.js 里
LABEL_TARGETS = ["public/i18n/index.js", "public/app.js"]

stats = {"HIT": 0, "SKIP": 0, "MISS": 0}


def report(kind, label):
    stats[kind] += 1
    print("[quick-entry] %-4s %s" % (kind, label))


def replace_once(rel, label, old, new):
    p = d / rel
    if not p.exists():
        return False
    s = p.read_text(encoding="utf-8")
    if new in s:
        report("SKIP", "%s (%s \u5df2\u5e94\u7528)" % (label, rel))
        return True
    if old not in s:
        return False
    s = s.replace(old, new)
    tmp = str(p) + ".hs-tmp"
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        f.write(s)
    os.replace(tmp, p)
    os.chmod(p, 0o644)
    report("HIT", "%s (%s)" % (label, rel))
    return True


if not replace_once("public/app.js", "\u5feb\u6377\u5165\u53e3\u6620\u5c04", MAP_OLD, MAP_NEW):
    report("MISS", "\u5feb\u6377\u5165\u53e3\u6620\u5c04 (public/app.js)")

for label, old, new in (
    ("\u5feb\u6377\u5165\u53e3\u6587\u6848 zh", LABEL_ZH_OLD, LABEL_ZH_NEW),
    ("\u5feb\u6377\u5165\u53e3\u6587\u6848 en", LABEL_EN_OLD, LABEL_EN_NEW),
):
    if not any(replace_once(rel, label, old, new) for rel in LABEL_TARGETS):
        report("MISS", "%s (\u5b57\u5178\u6587\u4ef6\u627e\u4e0d\u5230\u951a\u70b9)" % label)

print("[quick-entry] %d HIT / %d SKIP / %d MISS" % (stats["HIT"], stats["SKIP"], stats["MISS"]))
