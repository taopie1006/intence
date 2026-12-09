"""给 Intence 的 D1 store 增加 listVisits（读 Worker 写的 visits 表），
并让 server.mjs 的两个调用点 await —— D1 的查询是异步的。

幂等：整段函数用标记包住，重复执行会替换而不是叠加。
关键：D1 不可用时返回空统计，绝不让概览把整个后台进程打挂。
"""
import pathlib, sys

d = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/var/www/housescenery/Intence/current")

BEGIN = "  // ---------------- 访客统计（HouseScenery：Worker 写 D1 visits 表） ----------------"
END = "  function describe() {"

BLOCK = r'''  // ---------------- 访客统计（HouseScenery：Worker 写 D1 visits 表） ----------------
  // 口径与 lib/store.mjs 的 listVisits 一致：day 是 UTC+8，时段含首尾，
  // 明细按天拆（views / visitors / sources / referrers / pages）。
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
      const allRows = await d1.all("SELECT kind, SUM(count) AS n FROM visits GROUP BY kind");
      const total = { visitors: 0, views: 0 };
      for (const r of allRows) {
        if (r.kind === 'visitors') total.visitors = Number(r.n) || 0;
        if (r.kind === 'views') total.views = Number(r.n) || 0;
      }
      const rangeRows = await d1.all(
        "SELECT kind, SUM(count) AS n FROM visits WHERE day >= ? AND day <= ? GROUP BY kind",
        [from, to],
      );
      const range = { visitors: 0, views: 0 };
      for (const r of rangeRows) {
        if (r.kind === 'visitors') range.visitors = Number(r.n) || 0;
        if (r.kind === 'views') range.views = Number(r.n) || 0;
      }
      const dayRows = await d1.all(
        `SELECT day,
                SUM(CASE WHEN kind='views' THEN count ELSE 0 END) AS views,
                SUM(CASE WHEN kind='visitors' THEN count ELSE 0 END) AS visitors
           FROM visits GROUP BY day ORDER BY day DESC LIMIT 30`,
      );
      const days = dayRows.map((r) => ({
        day: String(r.day || ''), views: Number(r.views) || 0, visitors: Number(r.visitors) || 0,
      }));
      const rank = async (kind, max) => {
        const rows = await d1.all(
          `SELECT name, SUM(count) AS n FROM visits
            WHERE day >= ? AND day <= ? AND kind = ? GROUP BY name
            ORDER BY n DESC, name ASC LIMIT ${Number(max)}`,
          [from, to, kind],
        );
        return rows.map((r) => ({ name: String(r.name || ''), count: Number(r.n) || 0 }));
      };
      const [sources, referrers, pages] = await Promise.all([
        rank('source', 10), rank('referrer', 15), rank('page', 20),
      ]);
      return {
        period: key, from, to, total, range,
        detailViews: range.views, hasDetail: range.views > 0,
        days, sources, referrers, pages,
      };
    } catch {
      return blank();
    }
  }

'''

p = d / "lib/d1store.mjs"
s = p.read_text(encoding="utf-8")
if BEGIN in s and END in s:
    i = s.index(BEGIN)
    j = s.index(END, i)
    s = s[:i] + BLOCK + s[j:]
    print("d1store.mjs: listVisits block replaced")
elif "async function listVisits" not in s:
    if END not in s:
        raise SystemExit("d1store.mjs: describe() marker not found")
    s = s.replace(END, BLOCK + END, 1)
    print("d1store.mjs: listVisits added")
else:
    raise SystemExit("d1store.mjs: listVisits present but markers missing - manual fix needed")
if "    listVisits,\n" not in s:
    s = s.replace("    listNotFounds, deleteNotFound, clearOldNotFounds,\n",
                  "    listNotFounds, deleteNotFound, clearOldNotFounds,\n    listVisits,\n", 1)
tmp = str(p) + ".hs-tmp"
with open(tmp, "w", encoding="utf-8", newline="") as f:
    f.write(s)
import os
os.replace(tmp, p)
os.chmod(p, 0o644)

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
