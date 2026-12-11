/* Intence core/constants：清单分组与权限常量。物理搬运自 app.js，未改逻辑。 */
export const GROUP_ORDER = ['当前项目', '内容', '外观', '系统'];
export const GROUP_ORDER_EN = ['Current project', 'Content', 'Appearance', 'System'];
export const EDITOR_DENIED = new Set([
  'config-site', 'appearance-style', 'appearance-login', 'system-settings',
  'appearance-header', 'appearance-footer', 'appearance-blocks',
  'content-tools', 'content-affiliate', 'content-types', 'system-redirects', 'system-users',
]);

export const SIDEBAR_KEY = 'intence-sidebar-collapsed';
