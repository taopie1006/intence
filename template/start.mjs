#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const value = (name, fallback = '') => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const nonInteractive = flag('yes') || !process.stdin.isTTY;

async function ask(question, fallback) {
  if (nonInteractive) return fallback;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(`${question} [${fallback}]: `)).trim();
    return answer || fallback;
  } finally {
    rl.close();
  }
}

function randomSecret() {
  return crypto.randomBytes(32).toString('base64url');
}

function writeIfMissing(file, content) {
  if (fs.existsSync(file)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
  return true;
}

async function main() {
  console.log('Intence 首次向导');
  const name = value('name') || await ask('站点名称', '我的站点');
  const port = value('port') || await ask('后台端口', '43210');
  const basePath = value('base-path') || await ask('后台入口', '/admin');
  const auth = flag('no-auth') ? false : (await ask('启用登录（第一个访问者创建管理员）？y/n', 'y')).toLowerCase() !== 'n';

  const envFile = path.join(root, '.env');
  const madeEnv = writeIfMissing(envFile, [
    '# start.mjs 生成；改成自己的值后重启后台',
    `PORT=${port}`,
    'HOST=127.0.0.1',
    `BASE_PATH=${basePath}`,
    `AUTH_REQUIRED=${auth ? '1' : '0'}`,
    `SESSION_SECRET=${randomSecret()}`,
    `SITE_NAME=${name}`,
    `SITE_TAGLINE=`,
    '',
  ].join('\n'));
  console.log(madeEnv ? `已生成 .env（${auth ? '启用登录' : '本机免登录'}）` : '.env 已存在，保持不变');

  const template = JSON.parse(fs.readFileSync(path.join(root, 'projects.json'), 'utf8'));
  template.projects[0].name = name;
  const localFile = path.join(root, 'projects.local.json');
  const madeProjects = writeIfMissing(localFile, JSON.stringify(template, null, 2) + '\n');
  console.log(madeProjects ? '已生成 projects.local.json' : 'projects.local.json 已存在，保持不变');

  fs.mkdirSync(path.join(root, 'data'), { recursive: true });

  if (flag('skip-start')) return;
  const backend = path.join(root, '_intence', 'server.mjs');
  if (!fs.existsSync(backend)) {
    console.error('还没有后台：先运行 `intence init`（或从主仓组装 _intence/）。');
    process.exitCode = 1;
    return;
  }
  console.log(`启动后台：http://127.0.0.1:${port}${basePath || ''}/`);
  const child = spawn(process.execPath, [backend, '--port', port], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, INTENCE_ROOT: root },
  });
  child.on('exit', (code) => { process.exitCode = code ?? 0; });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
