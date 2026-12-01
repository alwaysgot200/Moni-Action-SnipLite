// 清单 / 语言包 / 随包程序一致性检查：node --test tests/*.test.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'action.json'), 'utf8'));
const mainLua = readFileSync(join(root, 'main.lua'), 'utf8');
const setupLua = readFileSync(join(root, 'setup.lua'), 'utf8');
const locales = Object.fromEntries(
  ['zh-CN', 'en'].map((lang) => [
    lang,
    JSON.parse(readFileSync(join(root, 'locales', `${lang}.json`), 'utf8')),
  ]),
);

// main.lua 里 MENUS 表的键：`  full = { args = ... }`
function menuIdsInLua() {
  const block = mainLua.slice(mainLua.indexOf('local MENUS = {'));
  return [...block.matchAll(/^\s{2}(\w+) = \{ args =/gm)].map((m) => m[1]).sort();
}

function referencedKeys() {
  const keys = new Set();
  if (manifest.display?.key) keys.add(manifest.display.key);
  if (manifest.setup?.label?.key) keys.add(manifest.setup.label.key);
  for (const page of manifest.settings?.pages ?? []) {
    if (page.label_key) keys.add(page.label_key);
  }
  for (const menu of manifest.menus ?? []) {
    if (menu.label_key) keys.add(menu.label_key);
  }
  for (const spec of Object.values(manifest.options ?? {})) {
    if (spec.label_key) keys.add(spec.label_key);
    if (spec.help_key) keys.add(spec.help_key);
  }
  for (const source of [mainLua, setupLua]) {
    for (const match of source.matchAll(/ctx\.t\(\s*["']([^"']+)["']/g)) {
      keys.add(match[1]);
    }
  }
  // 菜单完成后提示的键在 MENUS 表里以 done_key = "..." 出现，
  // 默认流程则直接 notify("done.capture")，两种都要算进来。
  for (const match of mainLua.matchAll(/done_key = "([^"]+)"/g)) keys.add(match[1]);
  for (const match of mainLua.matchAll(/notify\(\s*"([^"]+)"/g)) keys.add(match[1]);
  return [...keys].sort();
}

// fail("CODE", "文案键", "建议键") 里的文案键不是 ctx.t 形式，单独扫一遍
function scanLiteralKeys() {
  const text = `${mainLua}\n${setupLua}`;
  const keys = new Set();
  for (const match of text.matchAll(/fail\(\s*"[^"]+",\s*"([^"]+)"/g)) keys.add(match[1]);
  return [...keys].sort();
}

test('manifest 是 v2、ID/版本合法且只面向 Windows x64', () => {
  assert.equal(manifest.schema, 'moni-action-v2');
  assert.equal(manifest.id, '419bd5ecc42a10daf77e42da144cb9b6');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.type, 'script');
  assert.equal(manifest.engine.name, 'lua');
  assert.equal(manifest.entry, 'main.lua');
  assert.equal(manifest.setup?.entry, 'setup.lua');
  assert.deepEqual(manifest.compat.platforms, ['windows']);
  assert.deepEqual(manifest.compat.arch, ['x86_64']);
  assert.deepEqual(manifest.applies_to, []);
});

test('随包程序与 ini 都在库里，权限按最小化声明', () => {
  assert.equal(manifest.programs.length, 1);
  const program = manifest.programs[0];
  assert.equal(program.id, 'sniplite');
  assert.match(program.bundled, /^bin\/.+\.exe$/);
  assert.ok(existsSync(join(root, program.bundled)), `${program.bundled} 缺失`);
  assert.ok(existsSync(join(root, 'bin', 'sniplite.ini')), '随包 ini 缺失');
  assert.deepEqual(manifest.permissions, [`process.spawn:${program.id}`, 'notify']);
});

test('随包 ini 关闭全部全局热键、指定 gdi 截图后端', () => {
  const ini = readFileSync(join(root, 'bin', 'sniplite.ini'), 'utf8');
  for (const key of [
    'hotkey',
    'quick_hotkey',
    'pin_hotkey',
    'toggle_hotkey',
    'ocr_hotkey',
    'ocr_copy_hotkey',
  ]) {
    assert.match(ini, new RegExp(`^${key}=none$`, 'm'), `${key} 必须为 none`);
  }
  assert.match(ini, /^capture=gdi$/m);
});

test('右键菜单与 main.lua 的 MENUS 表一一对应', () => {
  const ids = (manifest.menus ?? []).map((menu) => menu.id);
  assert.ok(ids.length > 0 && ids.length <= 4, '菜单数必须 1..4');
  assert.deepEqual([...new Set(ids)], ids, '菜单 id 必须唯一');
  for (const id of ids) assert.match(id, /^[a-z][a-z0-9_]{0,31}$/);
  assert.deepEqual(menuIdsInLua(), [...ids].sort(), 'menus 与 MENUS 表不一致');
});

test('干净清单：不申请用不到的权限', () => {
  const allowed = new Set(['process.spawn:sniplite', 'notify']);
  for (const permission of manifest.permissions) {
    assert.ok(allowed.has(permission), `多余权限：${permission}`);
  }
  // 截图的复制/保存由 sniplite 自己完成，动作不该碰 Moni 的剪贴板与 OCR
  assert.ok(!manifest.permissions.some((p) => p.startsWith('clipboard')));
  assert.ok(!manifest.permissions.some((p) => p.startsWith('ocr')));
});

test('清单与脚本引用的文案在两种语言里都存在', () => {
  const keys = [...new Set([...referencedKeys(), ...scanLiteralKeys()])];
  for (const lang of ['zh-CN', 'en']) {
    const missing = keys.filter((key) => !(key in locales[lang]));
    assert.deepEqual(missing, [], `${lang} 缺少文案：${missing.join(', ')}`);
  }
});

test('两种语言的键集合严格一致', () => {
  assert.deepEqual(Object.keys(locales['zh-CN']).sort(), Object.keys(locales.en).sort());
});

test('选项默认值落在声明范围内', () => {
  for (const [name, spec] of Object.entries(manifest.options ?? {})) {
    if (spec.type === 'integer' || spec.type === 'number') {
      assert.ok(spec.default >= spec.min && spec.default <= spec.max, `${name} 默认值越界`);
    }
    if (spec.type === 'enum') {
      assert.ok(spec.values.includes(spec.default), `${name} 默认值不在枚举内`);
    }
    if (spec.type === 'boolean') {
      assert.equal(typeof spec.default, 'boolean', `${name} 默认值必须是布尔`);
    }
    assert.ok(spec.page, `${name} 必须归属某个设置页`);
    assert.ok(
      manifest.settings.pages.some((page) => page.id === spec.page),
      `${name} 的设置页 ${spec.page} 未声明`,
    );
  }
});

test('退出码映射覆盖 sniplite 的全部已知取值', () => {
  for (const name of ['EXIT_OK', 'EXIT_FAIL', 'EXIT_USAGE', 'EXIT_NOTHING', 'EXIT_HOTKEY']) {
    assert.match(mainLua, new RegExp(`local ${name} = \\d+`), `缺少 ${name}`);
  }
  assert.match(mainLua, /A502_CANCELLED/, '取消必须映射为 A502_CANCELLED');
  assert.match(mainLua, /A416_PROGRAM_UNAVAILABLE/, '缺程序必须映射为 A416');
  assert.match(mainLua, /A417_PROGRAM_LAUNCH_FAILED/, '启动失败必须映射为 A417');
});

test('不使用全局热键与模拟按键', () => {
  for (const banned of ['ctx.rpa', 'keybd_event', 'SendInput', 'SetForegroundWindow']) {
    assert.ok(!mainLua.includes(banned), `main.lua 不应出现 ${banned}`);
  }
});

test('只复用会话内单实例，绝不主动再起一个托盘守护', () => {
  // 无参运行会把自己变成守护进程，等于凭空多一个托盘；动作只准用子命令。
  assert.ok(!/"start"/.test(mainLua), 'main.lua 不得执行 start 子命令');
  const subs = new Set([...mainLua.matchAll(/\{\s*"([a-z]+)"/g)].map((m) => m[1]));
  assert.ok(subs.size > 0, '未找到任何 sniplite 子命令');
  for (const sub of subs) {
    assert.ok(
      ['capture', 'pin', 'settings', 'quit'].includes(sub),
      `未知子命令：${sub}`,
    );
  }
});

test('退出后台在本来没运行时按幂等成功处理', () => {
  assert.match(mainLua, /EXIT_NOT_RUNNING = 3/);
  assert.match(mainLua, /id == "quit" and code == EXIT_NOT_RUNNING/);
});
