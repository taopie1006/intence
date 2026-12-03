/**
 * Cloudflare D1 REST 客户端。
 *
 * 只做两件事：执行单条 SQL，或把一批 SQL 交给 D1 的 batch 接口执行。
 * 凭证从环境变量读（tokenEnv 由项目配置指定），不写进配置文件、不进日志。
 *
 * 参考：POST /accounts/{account_id}/d1/database/{database_id}/query
 *   body: { sql, params } 或 { batch: [{ sql, params }, ...] }
 *   result: [{ success, results, meta }]
 */

export function createD1(config = {}) {
  const { accountId, databaseId, tokenEnv = 'CLOUDFLARE_API_TOKEN' } = config;
  const apiBase = String(config.apiBase || 'https://api.cloudflare.com/client/v4').replace(/\/+$/, '');

  if (!accountId || !databaseId) {
    throw new Error('D1 配置缺少 accountId 或 databaseId');
  }

  const endpoint = `${apiBase}/accounts/${accountId}/d1/database/${databaseId}/query`;

  function token() {
    const value = process.env[tokenEnv] || '';
    if (!value) throw new Error(`未设置环境变量 ${tokenEnv}，无法访问 D1`);
    return value;
  }

  async function call(body) {
    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      throw new Error(`D1 请求失败：${e.message}`);
    }
    const payload = await res.json().catch(() => null);
    if (!res.ok || payload?.success === false) {
      const detail = (payload?.errors || []).map((e) => e.message).join('; ') || `HTTP ${res.status}`;
      throw new Error(`D1 API 错误：${detail}`);
    }
    const result = Array.isArray(payload?.result) ? payload.result : [];
    const failed = result.find((r) => r?.success === false);
    if (failed) throw new Error('D1 语句执行失败');
    return result;
  }

  return {
    /** SELECT：返回行数组 */
    async all(sql, params = []) {
      const [first] = await call({ sql, params });
      return first?.results || [];
    },
    /** INSERT/UPDATE/DELETE：返回变更行数 */
    async run(sql, params = []) {
      const [first] = await call({ sql, params });
      return Number(first?.meta?.changes || 0);
    },
    /** 多条语句一次提交（备份 + 整表写回用它） */
    async batch(statements) {
      return call({
        batch: statements.map((s) => ({ sql: s.sql, params: s.params || [] })),
      });
    },
    describe() {
      return {
        source: 'd1',
        accountId,
        databaseId,
        tokenEnv,
        tokenSet: Boolean(process.env[tokenEnv]),
        endpoint,
      };
    },
  };
}
