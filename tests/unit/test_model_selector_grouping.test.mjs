import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const web = new URL('../../app/assets/web/', import.meta.url);
const source = path => readFileSync(new URL(path, web), 'utf8');

function setup(initialConfig) {
  let loads = 0;
  let config = initialConfig;
  let tick;
  const context = vm.createContext({
    AgyProviders: { load() { loads++; if (config instanceof Error) throw config; return JSON.stringify(config); }, save() {} },
    document: { readyState: 'loading', addEventListener() {}, createElement: () => ({ setAttribute() {}, style: {} }) },
    setInterval(callback) { tick = callback; },
  });
  context.window = context;
  vm.runInContext(source('agy_providers.js'), context);
  vm.runInContext(source('generated/patches/provider_model_groups.js'), context);
  return { context, tick, loads: () => loads, setConfig: next => { config = next; } };
}

function group(context, labels) {
  const separators = [];
  const rows = labels.map(label => ({
    getAttribute: () => label,
    classList: { contains: () => true },
    parentNode: { insertBefore: separator => separators.push([label, separator.textContent]) },
  }));
  context.__agyAddSeparators({ querySelectorAll: () => rows });
  return separators;
}

const builtins = Array.from({ length: 60 }, (_, i) => `built-in-${i}`);

test('provider grouping reads the bridge once and retains duplicate-model labels', () => {
  const { context, loads } = setup({ useProviders: true, connections: [
    { id: 'a', name: 'Provider A', selected: ['alpha', 'beta'] },
    { id: 'b', name: 'Provider B', selected: ['alpha'] },
  ] });
  assert.equal(context.__agyProviderSpecs().length, 3);
  assert.deepEqual(group(context, [...builtins, 'alpha', 'beta', 'alpha (Provider B)']), [
    ['alpha', 'Provider A'], ['alpha (Provider B)', 'Provider B'],
  ]);
  assert.equal(loads(), 1);
});

test('built-in-only grouping has no fake header and stays cheap until refresh', () => {
  const { context, loads, setConfig } = setup({ useProviders: false, connections: [] });
  assert.deepEqual(group(context, builtins), []);
  assert.deepEqual(group(context, builtins), []);
  assert.equal(loads(), 1);
  setConfig({ useProviders: false, connections: [{ id: 'a', type: 'responses', selected: ['alpha'] }] });
  context.__agyRefreshProviderModels();
  assert.deepEqual(group(context, [...builtins, 'alpha']), [['alpha', 'OpenAI Responses API']]);
  assert.equal(loads(), 2);
});

test('a configured provider named Custom is distinct from an unknown model', () => {
  const { context } = setup({ useProviders: true, connections: [
    { id: 'named-custom', name: 'Custom', selected: ['alpha'] },
  ] });
  assert.deepEqual(group(context, ['built-in', 'alpha']), [['alpha', 'Custom']]);
  assert.equal(context.__agyGetProviderName('built-in'), 'Custom');
});


test('open selector updates renamed provider headers without a label change', () => {
  const config = name => ({ useProviders: true, connections: [{ id: 'a', name, selected: ['alpha'] }] });
  const { context, tick, loads, setConfig } = setup(config('Provider A'));
  const separators = new Set();
  const row = {
    getAttribute: () => 'alpha',
    classList: { contains: () => true },
    parentNode: { insertBefore(separator) {
      separator.remove = () => separators.delete(separator);
      separators.add(separator);
    } },
  };
  const panel = {
    querySelector: () => [...separators][0],
    querySelectorAll: selector => selector.startsWith('[data-agy-provider-sep') ? [...separators] : [row],
  };
  context.document.querySelector = () => panel;
  tick();
  assert.deepEqual([...separators].map(sep => sep.textContent), ['Provider A']);
  tick();
  assert.equal(loads(), 1);
  setConfig(config('Provider B'));
  context.__agyRefreshProviderModels();
  assert.equal(context.__agyProviderSpecs().length, 1);
  tick();
  assert.deepEqual([...separators].map(sep => sep.textContent), ['Provider B']);
  assert.equal(loads(), 2);
});

test('selector retries after a transient bridge read failure', () => {
  const { context, loads, setConfig } = setup(new Error('bridge temporarily unavailable'));
  assert.equal(context.__agyProviderSpecs().length, 0);
  setConfig({ useProviders: true, connections: [{ id: 'a', name: 'Provider A', selected: ['alpha'] }] });
  assert.deepEqual(group(context, ['alpha']), [['alpha', 'Provider A']]);
  assert.equal(context.__agyProviderSpecs().length, 1);
  assert.equal(loads(), 2);
});
