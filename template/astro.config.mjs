import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

// @theme 是给「用 AI 改外观」的人用的别名：复制 src/theme/default 一份改名，
// 改这里的别名指向新目录即可换整套布局/令牌，不用碰后台数据字段。
export default defineConfig({
  vite: {
    resolve: {
      alias: {
        '@theme': fileURLToPath(new URL('./src/theme/default', import.meta.url)),
      },
    },
  },
});
