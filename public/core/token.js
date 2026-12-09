/* Intence core/token：管理 Token 的本地存取与请求头。物理搬运自 app.js，未改逻辑。 */
export const TOKEN_KEY = 'intence-admin-token';
export const TOKEN_TTL = 15 * 24 * 60 * 60 * 1000;
export function saveAdminToken(v) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: v, exp: Date.now() + TOKEN_TTL }));
}
export function clearAdminToken() { localStorage.removeItem(TOKEN_KEY); }
export function loadAdminToken() {
  try {
    const raw = localStorage.getItem(TOKEN_KEY) || '';
    if (!raw) return '';
    let obj;
    try { obj = JSON.parse(raw); } catch { obj = { token: raw }; }
    if (!obj || !obj.token) return '';
    if (obj.exp && Date.now() > obj.exp) { clearAdminToken(); return ''; }
    return obj.token;
  } catch { return ''; }
}
export function tokenHeader() {
  // 首屏拉 /api/session 时还不知道 authMode，但只要本地有 token 就带上：
  // 服务端只在配了 ADMIN_TOKEN 时才认它，其它模式不会受影响。
  const tk = loadAdminToken();
  return tk ? { 'x-admin-token': tk } : {};
}
