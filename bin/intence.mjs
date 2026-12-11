#!/usr/bin/env node
/**
 * intence CLI（v0.7 过渡形态）
 *   intence init my-site [--template <path>] [--name "我的站点"] [--port 43210]
 *                [--base-path /admin] [--no-auth] [--no-install] [--skip-wizard]
 *
 * 模板仓库只放前台薄页面与契约数据；后台由本脚本从 Intence 主仓组装到 _intence/。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stripSiteSpecific } from './strip-site-specific.mjs';

const MAIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE_REPO = 'https://github.com/taopie1006/intence-template.git';
const VALUE_FLAGS = new Set(['template', 'dir', 'name', 'port', 'base-path']);

function usage() {
  console.log(`用法：intence init <目录> [选项]

选项：
  --template <路径>    模板仓库路径（默认用同级 intence-template，否则 clone GitHub）
  --name <名称>        站点名称（默认目录名）
  --port <端口>        后台端口（默认 43210）
  --base-path <路径>   后台入口（默认 /admin）
  --no-auth            本机免登录（默认启用登录，第一个访问者建管理员）
  --no-install         跳过 npm install
  --skip-wizard        跳过 start.mjs 首次向导`);
}

function parseArgs(args) {
  const flags = new Set();
  const values = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    if (VALUE_FLAGS.has(key)) {
      const next = args[++i];
      if (!next) throw new Error(`--${key} 缺少值`);
      values[key] = next;
    } else {
      flags.add(key);
    }
  }
  return { flags, values, positional };
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDir(src, dest, skip = new Set(), rootSkip = new Set()) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip.has(entry.name) || rootSkip.has(entry.name)) continue;
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to, skip);
    else if (entry.isFile()) copyFile(from, to);
  }
}

function resolveTemplate(explicit) {
  if (explicit) {
    const dir = path.resolve(explicit);
    if (!fs.existsSync(path.join(dir, 'package.json'))) throw new Error(`模板目录不是有效仓库：${dir}`);
    return { dir, temp: '' };
  }
  const sibling = path.resolve(MAIN_ROOT, '..', 'intence-template');
  if (fs.existsSync(path.join(sibling, 'package.json'))) return { dir: sibling, temp: '' };

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'intence-template-'));
  console.log(`本地没有模板仓库，正在 clone ${TEMPLATE_REPO} ...`);
  const result = spawnSync('git', ['clone', '--depth', '1', TEMPLATE_REPO, temp], { stdio: 'inherit' });
  if (result.status !== 0) {
    fs.rmSync(temp, { recursive: true, force: true });
    throw new Error('clone 模板仓库失败；可用 --template 指定本地路径');
  }
  return { dir: temp, temp };
}

function assembleBackend(target) {
  const dest = path.join(target, '_intence');
  fs.mkdirSync(dest, { recursive: true });
  copyFile(path.join(MAIN_ROOT, 'server.mjs'), path.join(dest, 'server.mjs'));
  copyDir(path.join(MAIN_ROOT, 'lib'), path.join(dest, 'lib'));
  // public/manifest.json 是青松线上清单（带站点专有区块），项目清单用的是站点根 manifest.json。
  copyDir(path.join(MAIN_ROOT, 'public'), path.join(dest, 'public'), new Set(['manifest.json']));
  copyFile(path.join(MAIN_ROOT, 'package.json'), path.join(dest, 'package.json'));

  // 通用模板不带站点专有后端能力：deals / tools / products / affiliate-links。
  // 只改 _intence/ 副本，主仓源码与两站线上零改动；规则失配会直接抛错。
  const stripped = stripSiteSpecific(dest);

  // 剥完必须语法正确，否则这次组装判失败，不让坏代码流到站点。
  for (const rel of ['server.mjs', 'public/app.js', 'public/core/constants.js', 'public/i18n/index.js']) {
    const full = path.join(dest, rel);
    if (!fs.existsSync(full)) continue;
    const chk = spawnSync(process.execPath, ['--check', full], { stdio: 'pipe' });
    if (chk.status !== 0) {
      throw new Error(`剥离后语法检查失败：${rel}\n${chk.stderr?.toString() || ''}`);
    }
  }

  const version = JSON.parse(fs.readFileSync(path.join(MAIN_ROOT, 'package.json'), 'utf8')).version;
  fs.writeFileSync(path.join(dest, 'MANAGED'), `Intence 后台组装产物 v${version}，请勿手改。\n`, 'utf8');
  fs.writeFileSync(path.join(dest, 'source.json'), JSON.stringify({
    source: 'intence', version, assembledAt: new Date().toISOString(),
  }, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(dest, 'README.md'), [
    '# _intence（MANAGED）',
    '',
    '后台由 `intence init` 从 Intence 主仓组装。要改功能请改主仓后重新组装，不要在这里改。',
    '',
    '后台从站点根读 `.env` / `projects.local.json` / `src/data/` / `data/`。',
    '',
    '已剥离站点专有后端能力（deals / tools / products / affiliate-links）：',
    stripped.map((f) => `  - ${f}`).join('\n'),
    '',
  ].join('\n'), 'utf8');

  const pkgPath = path.join(target, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (pkg.version !== version) {
    pkg.version = version;
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  }
  return version;
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} 失败（${result.status}）`);
}

function main() {
  const command = process.argv[2];
  if (!command || command === 'help' || command === '--help' || command === '-h') {
    usage();
    return;
  }
  if (command !== 'init') throw new Error(`未知命令：${command}`);

  const { flags, values, positional } = parseArgs(process.argv.slice(3));
  const dirArg = values.dir || positional[0] || 'my-site';
  const target = path.resolve(process.cwd(), dirArg);
  if (fs.existsSync(target) && fs.readdirSync(target).length > 0) {
    throw new Error(`目标目录非空：${target}（换一个目录或先清空）`);
  }

  const { dir: templateDir, temp } = resolveTemplate(values.template);
  try {
    fs.mkdirSync(target, { recursive: true });
    // 只跳过站点根的 data/（运行时数据）；src/data/ 是内容，必须复制。
    copyDir(
      templateDir,
      target,
      new Set(['.git', 'node_modules', 'dist', '.astro', '.env', 'projects.local.json', '_intence']),
      new Set(['data']),
    );
    const version = assembleBackend(target);
    console.log(`已创建 ${target}（模板 + 后台 v${version}）`);

    if (!flags.has('no-install')) {
      console.log('安装依赖 ...');
      run('npm', ['install', '--no-audit', '--no-fund'], target);
    }

    if (!flags.has('skip-wizard')) {
      const args = [path.join(target, 'start.mjs'), '--yes'];
      if (values.name) args.push('--name', values.name);
      if (values.port) args.push('--port', values.port);
      if (values['base-path']) args.push('--base-path', values['base-path']);
      if (flags.has('no-auth')) args.push('--no-auth');
      args.push('--skip-start');
      run(process.execPath, args, target);
    }

    console.log('\n下一步：');
    console.log(`  cd ${dirArg}`);
    console.log('  npm run build        # 构建前台');
    console.log('  node start.mjs       # 起后台并跟随向导');
  } finally {
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(`intence: ${error.message}`);
  process.exitCode = 1;
}
