'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  classify, parseBrief, generateMilestones, acceptanceChecklist,
} = require('../lib/parser');
const { parseWithLlm, sanitizeItems } = require('../lib/llm');
const { exportMarkdown } = require('../lib/export');
const { SAMPLE } = require('../lib/sample');

test('classifies English items into the five categories', () => {
  assert.equal(classify('Students can search events on a page'), 'Feature');
  assert.equal(classify('Import the old Excel data'), 'Data');
  assert.equal(classify('Delivery deadline is next Friday'), 'Delivery');
  assert.equal(classify('Acceptance: test the sign-up flow'), 'Acceptance');
  assert.equal(classify('Must not break existing accounts, privacy risk'), 'Risk');
});

test('classifies Chinese items', () => {
  assert.equal(classify('需要一个登录页面'), 'Feature');
  assert.equal(classify('把数据导出成表格'), 'Data');
  assert.equal(classify('交付时提供源码和部署说明'), 'Delivery');
  assert.equal(classify('验收时检查导出结果'), 'Acceptance');
  assert.equal(classify('不能影响现有账号，担心数据安全'), 'Risk');
});

test('parseBrief splits lines, bullets and sentences; dedupes', () => {
  const items = parseBrief('- Users can log in.\n- Users can log in.\nExport CSV data; verify the export.');
  assert.equal(items.length, 3);
  assert.equal(items[0].category, 'Feature');
  assert.equal(items[1].category, 'Data');
  assert.equal(items[2].category, 'Acceptance');
});

test('priority detection', () => {
  const [a, b, c] = parseBrief(
    'This is urgent and must work\nNice to have a dark mode page\nA normal search page'
  );
  assert.equal(a.priority, 'high');
  assert.equal(b.priority, 'low');
  assert.equal(c.priority, 'medium');
});

test('sample brief produces items across categories', () => {
  const items = parseBrief(SAMPLE.rawText);
  const cats = new Set(items.map((i) => i.category));
  assert.ok(items.length >= 8, `expected >=8 items, got ${items.length}`);
  for (const c of ['Feature', 'Data', 'Delivery', 'Acceptance', 'Risk']) {
    assert.ok(cats.has(c), `missing category ${c}`);
  }
});

test('milestones include scope + delivery always, others by category', () => {
  const onlyFeature = generateMilestones([{ category: 'Feature' }], new Date('2026-12-22'));
  assert.deepEqual(
    onlyFeature.map((m) => m.title),
    ['Scope confirmation', 'Core features built', 'Delivery & handover']
  );
  assert.equal(onlyFeature[0].due, '2026-12-23');

  const full = generateMilestones(parseBrief(SAMPLE.rawText), new Date('2026-12-22'));
  assert.equal(full.length, 5);
});

test('acceptance checklist reuses acceptance items plus universal checks', () => {
  const list = acceptanceChecklist(parseBrief(SAMPLE.rawText));
  assert.ok(list.length >= 5);
  assert.ok(list.some((c) => c.label.includes('confirmed the structured brief')));
  assert.ok(list.every((c) => c.done === false));
});

test('LLM path: no key -> null (rule fallback), bad payload -> null', async () => {
  assert.equal(await parseWithLlm('anything', {}), null);
  const badFetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'not json' } }] }) });
  assert.equal(
    await parseWithLlm('x', { BRIEFBOARD_LLM_API_KEY: 'test' }, badFetch),
    null
  );
});

test('LLM path: valid payload is sanitized', async () => {
  const goodFetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [{ message: { content: '[{"title":"Login page","category":"Feature","priority":"high"},{"title":"Weird","category":"Nope","priority":"x"}]' } }],
    }),
  });
  const items = await parseWithLlm('x', { BRIEFBOARD_LLM_API_KEY: 'test' }, goodFetch);
  assert.equal(items.length, 2);
  assert.equal(items[1].category, 'Feature'); // unknown category coerced
  assert.equal(items[1].priority, 'medium');
  assert.equal(sanitizeItems('nope'), null);
});

test('markdown export contains scope, milestones and checklist', () => {
  const items = parseBrief(SAMPLE.rawText).map((i, n) => ({ id: String(n), status: 'todo', ...i }));
  const md = exportMarkdown({
    id: 'demo', title: SAMPLE.title, client: SAMPLE.client, rawText: SAMPLE.rawText,
    engine: 'rules', createdAt: '2026-12-22T00:00:00.000Z',
    items, milestones: generateMilestones(items), checklist: acceptanceChecklist(items),
  });
  assert.match(md, /# Brief confirmation/);
  assert.match(md, /## Structured requirements/);
  assert.match(md, /### Risk/);
  assert.match(md, /## Milestones/);
  assert.match(md, /## Acceptance checklist/);
});
