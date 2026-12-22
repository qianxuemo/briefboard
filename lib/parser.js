'use strict';

/**
 * Rule-based brief parser.
 *
 * This is the offline "AI-assisted" engine: it splits free-form client text
 * into requirement items and classifies each one. It is deliberately honest
 * about what it is — deterministic rules, not a trained model. When an LLM
 * API key is configured (see lib/llm.js), the server tries the LLM first
 * and falls back to these rules on any failure.
 */

const CATEGORIES = ['Feature', 'Data', 'Delivery', 'Acceptance', 'Risk'];

// Keyword tables, English + Chinese, checked in order. Risk and Acceptance
// are checked first because they often share words with Feature items
// (e.g. "must not break existing login" is a risk, not a feature).
const RULES = [
  {
    category: 'Risk',
    keywords: [
      'risk', 'concern', 'worried', 'avoid', 'must not', "don't break",
      'do not break', 'security', 'privacy', 'permission', 'compliance',
      '风险', '担心', '不能影响', '不要影响', '安全', '隐私', '权限', '合规', '避免',
    ],
  },
  {
    category: 'Acceptance',
    keywords: [
      'accept', 'acceptance', 'test', 'verify', 'check that', 'criteria',
      'done when', 'sign off', 'sign-off', 'qa ',
      '验收', '测试', '验证', '检查', '确认无误', '交付标准',
    ],
  },
  {
    category: 'Delivery',
    keywords: [
      'deadline', 'deliver', 'delivery', 'deploy', 'launch', 'handover',
      'hand over', 'documentation', 'readme', 'source code', 'by friday',
      'by monday', 'by next', 'timeline', 'schedule',
      '截止', '交付', '上线', '部署', '源码', '文档', '说明', '交接', '工期',
    ],
  },
  {
    category: 'Data',
    keywords: [
      'data', 'database', 'excel', 'csv', 'spreadsheet', 'import',
      'export', 'table', 'field', 'report', 'dashboard data', 'api data',
      '数据', '数据库', '表格', '导入', '导出', '字段', '报表', '对接',
    ],
  },
  {
    category: 'Feature',
    keywords: [
      'feature', 'page', 'screen', 'button', 'login', 'search', 'filter',
      'upload', 'notification', 'user can', 'users can', 'should be able',
      '功能', '页面', '按钮', '登录', '搜索', '筛选', '上传', '通知', '可以',
    ],
  },
];

const HIGH_PRIORITY = [
  'must', 'urgent', 'critical', 'important', 'asap', 'required',
  '必须', '紧急', '重要', '一定要', '务必',
];
const LOW_PRIORITY = [
  'nice to have', 'optional', 'if possible', 'maybe', 'later', 'someday',
  '可选', '如果可以', '以后', '有空', '最好能',
];

function classify(text) {
  const lower = ` ${text.toLowerCase()} `;
  for (const rule of RULES) {
    if (rule.keywords.some((k) => lower.includes(k))) return rule.category;
  }
  return 'Feature';
}

function priorityOf(text) {
  const lower = text.toLowerCase();
  if (HIGH_PRIORITY.some((k) => lower.includes(k))) return 'high';
  if (LOW_PRIORITY.some((k) => lower.includes(k))) return 'low';
  return 'medium';
}

/** Split raw brief text into candidate requirement sentences. */
function splitSentences(raw) {
  return String(raw || '')
    .split(/\r?\n+/)
    .flatMap((line) =>
      line
        .replace(/^\s*(?:[-*•·]|\d+[.)、])\s*/, '') // strip bullet / numbering
        .split(/(?<=[.!?。！？;；])\s+/)
    )
    .map((s) => s.replace(/[.!?。！？;；\s]+$/, '').trim())
    .filter((s) => s.length >= 4);
}

/**
 * Parse a raw client brief into structured requirement items.
 * @returns {Array<{title:string, category:string, priority:string}>}
 */
function parseBrief(raw) {
  const seen = new Set();
  const items = [];
  for (const sentence of splitSentences(raw)) {
    const key = sentence.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      title: sentence.length > 140 ? `${sentence.slice(0, 137)}...` : sentence,
      category: classify(sentence),
      priority: priorityOf(sentence),
    });
  }
  return items;
}

const MILESTONE_TEMPLATES = [
  {
    key: 'scope',
    title: 'Scope confirmation',
    offsetDays: 1,
    always: true,
    detail: 'Share this structured brief with the client and get written sign-off before building.',
  },
  {
    key: 'core',
    title: 'Core features built',
    offsetDays: 4,
    categories: ['Feature'],
    detail: 'Implement the Feature items, highest priority first. Demo early, demo often.',
  },
  {
    key: 'data',
    title: 'Data & integrations ready',
    offsetDays: 6,
    categories: ['Data'],
    detail: 'Imports, exports, tables and API connections working with real sample data.',
  },
  {
    key: 'review',
    title: 'Review against acceptance criteria',
    offsetDays: 8,
    categories: ['Acceptance', 'Risk'],
    detail: 'Walk every Acceptance and Risk item with the client; fix or explicitly defer.',
  },
  {
    key: 'delivery',
    title: 'Delivery & handover',
    offsetDays: 10,
    always: true,
    detail: 'Source code, run/deploy notes, and a short handover walkthrough.',
  },
];

/**
 * Generate milestones from parsed items. Milestones tied to a category are
 * only included when the brief actually contains items of that category.
 * @param {Array} items parsed requirement items
 * @param {Date} [start] project start date (defaults to today)
 */
function generateMilestones(items, start = new Date()) {
  const present = new Set(items.map((i) => i.category));
  return MILESTONE_TEMPLATES.filter(
    (t) => t.always || t.categories.some((c) => present.has(c))
  ).map((t) => {
    const due = new Date(start);
    due.setDate(due.getDate() + t.offsetDays);
    return {
      title: t.title,
      detail: t.detail,
      due: due.toISOString().slice(0, 10),
      done: false,
    };
  });
}

/**
 * Acceptance checklist: every Acceptance item becomes a checkable criterion,
 * plus two universal ones every freelance delivery should pass.
 */
function acceptanceChecklist(items) {
  const fromBrief = items
    .filter((i) => i.category === 'Acceptance')
    .map((i) => ({ label: i.title, done: false }));
  return [
    ...fromBrief,
    { label: 'Client confirmed the structured brief in writing', done: false },
    { label: 'Delivered work matches every high-priority item', done: false },
    { label: 'Source code and run instructions handed over', done: false },
  ];
}

module.exports = {
  CATEGORIES,
  classify,
  priorityOf,
  splitSentences,
  parseBrief,
  generateMilestones,
  acceptanceChecklist,
};
