'use strict';

/** Render a project as a Markdown brief-confirmation document. */

const { CATEGORIES } = require('./parser');

const STATUS_LABEL = {
  todo: 'To do',
  doing: 'In progress',
  review: 'In review',
  done: 'Done',
};

function exportMarkdown(project) {
  const lines = [
    `# Brief confirmation — ${project.title}`,
    '',
    `- Client: ${project.client || '(not specified)'}`,
    `- Created: ${project.createdAt.slice(0, 10)}`,
    `- Structured by: BriefBoard (${project.engine === 'llm' ? 'LLM-assisted' : 'rule engine'})`,
    '',
    '## Original client brief',
    '',
    '> ' + project.rawText.split('\n').join('\n> '),
    '',
    '## Structured requirements',
  ];

  for (const category of CATEGORIES) {
    const items = project.items.filter((i) => i.category === category);
    if (!items.length) continue;
    lines.push('', `### ${category}`, '');
    for (const item of items) {
      const box = item.status === 'done' ? 'x' : ' ';
      lines.push(
        `- [${box}] ${item.title} _(priority: ${item.priority}, status: ${STATUS_LABEL[item.status] || item.status})_`
      );
    }
  }

  lines.push('', '## Milestones', '');
  for (const m of project.milestones) {
    lines.push(`- [${m.done ? 'x' : ' '}] **${m.title}** — due ${m.due}. ${m.detail}`);
  }

  lines.push('', '## Acceptance checklist', '');
  for (const c of project.checklist) {
    lines.push(`- [${c.done ? 'x' : ' '}] ${c.label}`);
  }

  lines.push(
    '',
    '---',
    '',
    'Please reply confirming this scope, or mark anything that should change.',
    'Work outside this list will be quoted separately before it is done.',
    ''
  );
  return lines.join('\n');
}

module.exports = { exportMarkdown, STATUS_LABEL };
