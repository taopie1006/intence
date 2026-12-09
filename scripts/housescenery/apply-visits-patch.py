"""给 Intence 的 D1 store 增加 listVisits（读 Worker 写的 visits 表），
并让 server.mjs 的两个调用点 await —— D1 的查询是异步的。

幂等：整段函数用标记包住，重复执行会替换而不是叠加。
关键：D1 不可用时返回空统计，绝不让概览把整个后台进程打挂。

2026-12-09：读取端加应用层清洗（lib/visit-filter.mjs），把维护 / 接口 /
feed / 静态资源路径、本站来源和登录回调来源从概览里剔掉。规则通用，站点
域名从项目配置的 siteUrl / brand.siteUrl 注入，不在这里写具体域名。线上 D1
令牌只读，旧数据删不掉，只能在读的时候按同一套规则重算。
新版本仓库里已有通用 listVisits，本脚本检测到就跳过注入，只补 await。
"""
import pathlib, sys

d = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/var/www/housescenery/Intence/current")

BEGIN = "  // ---------------- 访客统计（HouseScenery：Worker 写 D1 visits 表） ----------------"
END = "  function describe() {"

IMPORT_LINE = "import { isTrackablePath, isJunkReferrer } from './visit-filter.mjs';\n"

BLOCK = r'''  // ---------------- 访客统计（HouseScenery：Worker 写 D1 visits 表） ----------------
  // 口径与 lib/store.mjs 的 listVisits 一致：day 是 UTC+8，时段含首尾，
  // 明细按天拆（views / visitors / sources / referrers / pages）。
  // 2026-12-09：D1 表里历史脏数据由读取端按应用层规则剔除；令牌只读，不改表。
  // 站点域名和额外黑名单由项目配置注入，规则代码本身不认具体站点。
  const OWN_HOSTS = Array.isArray(options.ownHosts) ? options.ownHosts : [];
  const BLOCKED_REFERRERS = Array.isArray(options.blockedReferrers) ? options.blockedReferrers : [];

  function visitDay(offsetDays = 0) {
    return new Date(Date.now() + 8 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);
  }
  function visitPeriodRange(period) {
    const today = visitDay(0);
    switch (period) {
      case 'yesterday': { const y = visitDay(-1); return { from: y, to: y }; }
      case '7d': return { from: visitDay(-6), to: today };
      case '14d': return { from: visitDay(-13), to: today };
      case 'month': return { from: today.slice(0, 7) + '-01', to: today };
      case 'today':
      default: return { from: today, to: today };
    }
  }

  async function listVisits(period = 'today') {
    const key = ['today', 'yesterday', '7d', '14d', 'month'].includes(period) ? period : 'today';
    const { from, to } = visitPeriodRange(key);
    const blank = () => ({
      period: key, from, to,
      total: { visitors: 0, views: 0 }, range: { visitors: 0, views: 0 },
      detailViews: 0, hasDetail: false,
      days: [], sources: [], referrers: [], pages: [],
    });
    // Worker 还没部署 / D1 抖动 / 表还没建：返回空统计，绝不让概览打挂后台
    try {
      // 一次取全表（量很小），当天累计和时段累计用同一份数据重算，口径不会互相打架。
      const rows = await d1.all(
        'SELECT day, kind, name, SUM(count) AS n FROM visits GROUP BY day, kind, name',
      );
      const totalRaw = { visitors: 0, views: 0 };
      const dayRaw = {};
      const sourcesRaw = {};
      const referrers = [];
      const pages = [];
      const junkPagesByDay = {};
      let junkPageTotal = 0;
      let junkReferrerTotal = 0;
      for (const r of rows) {
        const day = String(r.day || '');
        const kind = String(r.kind || '');
        const name = String(r.name || '');
        const n = Number(r.n) || 0;
        if (kind === 'visitors' || kind === 'views') {
          const bucket = kind === 'visitors' ? 'visitors' : 'views';
          totalRaw[bucket] += n;
          if (!dayRaw[day]) dayRaw[day] = { visitors: 0, views: 0 };
          dayRaw[day][bucket] += n;
        } else if (kind === 'source') {
          if (day >= from && day <= to) sourcesRaw[name] = (Number(sourcesRaw[name]) || 0) + n;
        } else if (kind === 'referrer') {
          if (day < from || day > to) continue;
          if (isJunkReferrer(name, OWN_HOSTS, BLOCKED_REFERRERS)) {
            junkReferrerTotal += n;
          } else {
            referrers.push({ name, n, day });
          }
        } else if (kind === 'page') {
          const trackable = isTrackablePath(name);
          if (!trackable) {
            junkPagesByDay[day] = (Number(junkPagesByDay[day]) || 0) + n;
            junkPageTotal += n;
          }
          if (day >= from && day <= to && trackable) pages.push({ name, n, day });
        }
      }
      // 每条浏览只会落一个 page 行：用被剔除的 page 计数反推被剔除的浏览量。
      const cleanViews = (day) => Math.max(0, (Number(dayRaw[day]?.views) || 0)
        - (Number(junkPagesByDay[day]) || 0));
      const total = {
        visitors: totalRaw.visitors,
        views: Math.max(0, totalRaw.views - junkPageTotal),
      };
      const range = { visitors: 0, views: 0 };
      const days = [];
      for (const [day, x] of Object.entries(dayRaw)) {
        const views = cleanViews(day);
        days.push({ day, views, visitors: Number(x.visitors) || 0 });
        if (day >= from && day <= to) {
          range.views += views;
          range.visitors += Number(x.visitors) || 0;
        }
      }
      days.sort((a, b) => (a.day < b.day ? 1 : -1));
      // 被剔除的来源当时都归在「其他网站」，等量还回「直接访问」。
      const sources = { ...sourcesRaw };
      if (junkReferrerTotal) {
        sources.other = Math.max(0, (Number(sources.other) || 0) - junkReferrerTotal);
        sources.direct = (Number(sources.direct) || 0) + junkReferrerTotal;
      }
      const rank = (items, max) => {
        const merged = {};
        for (const item of items) merged[item.name] = (Number(merged[item.name]) || 0) + item.n;
        return Object.entries(merged)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
          .slice(0, max);
      };
      return {
        period: key, from, to, total, range,
        detailViews: range.views, hasDetail: range.views > 0,
        days: days.slice(0, 30),
        sources: rank(Object.entries(sources).map(([name, n]) => ({ name, n })), 10),
        referrers: rank(referrers, 15),
        pages: rank(pages, 20),
      };
    } catch {
      return blank();
    }
  }

'''

p = d / "lib/d1store.mjs"
s = p.read_text(encoding="utf-8")
if IMPORT_LINE not in s:
    s = IMPORT_LINE + s
# 旧版本的块要从项目配置拿站点域名，工厂签名必须能收 options
s = s.replace("export function createD1Store(d1) {", "export function createD1Store(d1, options = {}) {", 1)
if BEGIN in s and END in s:
    i = s.index(BEGIN)
    j = s.index(END, i)
    s = s[:i] + BLOCK + s[j:]
    print("d1store.mjs: listVisits block replaced")
elif "async function listVisits" in s:
    print("d1store.mjs: generic listVisits already present, skip")
else:
    if END not in s:
        raise SystemExit("d1store.mjs: describe() marker not found")
    s = s.replace(END, BLOCK + END, 1)
    print("d1store.mjs: listVisits added")
if "    listVisits,\n" not in s:
    s = s.replace("    listNotFounds, deleteNotFound, clearOldNotFounds,\n",
                  "    listNotFounds, deleteNotFound, clearOldNotFounds,\n    listVisits,\n", 1)
tmp = str(p) + ".hs-tmp"
with open(tmp, "w", encoding="utf-8", newline="") as f:
    f.write(s)
import os
os.replace(tmp, p)
os.chmod(p, 0o644)

# 公共清洗规则必须跟补丁一起进版本目录，否则 import 会 404
src = pathlib.Path(__file__).resolve().parent.parent.parent / "lib" / "visit-filter.mjs"
if not src.exists():
    src = pathlib.Path(__file__).resolve().parent / "visit-filter.mjs"
if not src.exists():
    raise SystemExit("visit-filter.mjs not found next to patch script")
dst = d / "lib" / "visit-filter.mjs"
dst.write_text(src.read_text(encoding="utf-8"), encoding="utf-8")
os.chmod(dst, 0o644)

p = d / "server.mjs"
s = p.read_text(encoding="utf-8")
subs = [
    ("return json(res, storeFor(currentProject(url)).listVisits(url.searchParams.get('period') || 'today'));",
     "return json(res, await storeFor(currentProject(url)).listVisits(url.searchParams.get('period') || 'today'));"),
    ("try { if (user.role === 'admin') visits = storeFor(pid).listVisits(url.searchParams.get('period') || 'today'); } catch",
     "try { if (user.role === 'admin') visits = await storeFor(pid).listVisits(url.searchParams.get('period') || 'today'); } catch"),
]
for old, new in subs:
    s = s.replace(old, new)
tmp = str(p) + ".hs-tmp"
with open(tmp, "w", encoding="utf-8", newline="") as f:
    f.write(s)
os.replace(tmp, p)
os.chmod(p, 0o644)
print("done")
