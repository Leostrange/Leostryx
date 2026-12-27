import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
const read = name => readFileSync(new URL('../../app/assets/web/' + name, import.meta.url), 'utf8');
const bundle = read('generated/main.js');
const provider = bundle.split('yQc=({children:a})=>')[1].split(',zQc=')[0];
function show(window, mount) {
  const H = { useState: () => [null, mount], useCallback: f => f, useMemo: f => f(), createElement: (_,props) => props.value };
  return runInNewContext('(()=>' + provider + ')()', { H, window, xQc: {}, a: null }).show;
}
test('Новая форма возвращает путь без монтирования FastPick', async () => {
  const open = show({ agyPickProject: async o => o.initialPath + '/Мистер Комик' }, () => assert.fail('FastPick открылся'));
  assert.equal(await open({initialPath:'/a'}), '/a/Мистер Комик');
  assert.ok(!read('agy_home_ux.js').includes('checkFolderPicker'));
  assert.ok(read('index.html').indexOf('agy_project_picker.js?v=') > 0);
});
test('Если модуль не загружен, остаётся штатный выбор папки', async () => {
  const open = show({}, o => o.resolve(o.options.initialPath));
  assert.equal(await open({initialPath:'/a'}), '/a');
});
test('Создание папки с пробелом и кириллицей, проверка результата и ошибок', async t => {
  const script = read('agy_project_picker.js');
  const prepare = runInNewContext(script.slice(script.indexOf('async function prepare'), script.indexOf('function openDialog')) + '\nprepare', {text: ru => ru});
  const root = mkdtempSync(join(tmpdir(), 'leostryx-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const options = {statPath: async p => {const info = statSync(p,{throwIfNoEntry:false});return {exists:!!info,isDirectory:!!info?.isDirectory()};},createDirectory:async p=>mkdirSync(p)};
  for (const name of [' ','.','..','a/b','a\\b']) await assert.rejects(prepare(options, root, name), /Проверьте/);
  const path = await prepare(options, root, ' Мистер Комик ');
  assert.equal(path, root + '/Мистер Комик');
  assert.ok(statSync(path).isDirectory());
  assert.equal(await prepare(options, path, null), path);
  await assert.rejects(prepare({...options,createDirectory:async()=>{}}, root, 'Пусто'));
  await assert.rejects(prepare(options, root + '/нет', null), /недоступна/);
});
