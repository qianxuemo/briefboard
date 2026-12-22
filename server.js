'use strict';

/**
 * BriefBoard server — Node.js standard library only.
 * Run:  node server.js        (then open http://localhost:3000)
 * Env:  PORT, BRIEFBOARD_DATA, BRIEFBOARD_LLM_API_KEY (optional, see lib/llm.js)
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const store = require('./lib/store');
const { parseBrief, generateMilestones, acceptanceChecklist } = require('./lib/parser');
const { parseWithLlm, llmConfigured } = require('./lib/llm');
const { exportMarkdown } = require('./lib/export');
const { SAMPLE } = require('./lib/sample');

const PORT = Number(process.env.PORT) || 3000;
const STATUSES = ['todo', 'doing', 'review', 'done'];
const db = store.load();

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(payload);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) reject(new Error('body too large'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function createProject({ title, client, rawText }) {
  const llmItems = await parseWithLlm(rawText);
  const items = (llmItems || parseBrief(rawText)).map((item) => ({
    id: store.id(),
    status: 'todo',
    ...item,
  }));
  const project = {
    id: store.id(),
    title: String(title || 'Untitled project').slice(0, 120),
    client: String(client || '').slice(0, 120),
    rawText: String(rawText || ''),
    engine: llmItems ? 'llm' : 'rules',
    createdAt: new Date().toISOString(),
    items,
    milestones: generateMilestones(items).map((m) => ({ id: store.id(), ...m })),
    checklist: acceptanceChecklist(items).map((c) => ({ id: store.id(), ...c })),
  };
  db.projects.unshift(project);
  store.save(db);
  return project;
}

const findProject = (pid) => db.projects.find((p) => p.id === pid);

async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]

  if (req.method === 'GET' && url.pathname === '/api/state') {
    return sendJson(res, 200, { projects: db.projects, llm: llmConfigured() });
  }

  if (req.method === 'POST' && url.pathname === '/api/projects') {
    const body = await readJson(req);
    if (!String(body.rawText || '').trim()) {
      return sendJson(res, 400, { error: 'rawText (the client brief) is required' });
    }
    return sendJson(res, 201, await createProject(body));
  }

  if (req.method === 'POST' && url.pathname === '/api/sample') {
    return sendJson(res, 201, await createProject(SAMPLE));
  }

  // /api/projects/:id[/export.md]
  if (parts[1] === 'projects' && parts[2]) {
    const project = findProject(parts[2]);
    if (!project) return sendJson(res, 404, { error: 'project not found' });

    if (req.method === 'GET' && parts[3] === 'export.md') {
      res.writeHead(200, {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="brief-${project.id}.md"`,
      });
      return res.end(exportMarkdown(project));
    }
    if (req.method === 'DELETE' && !parts[3]) {
      db.projects = db.projects.filter((p) => p.id !== project.id);
      store.save(db);
      return sendJson(res, 200, { ok: true });
    }
  }

  // /api/items/:id/status   { projectId, status }
  if (req.method === 'PATCH' && parts[1] === 'items' && parts[3] === 'status') {
    const body = await readJson(req);
    const project = findProject(body.projectId);
    const item = project?.items.find((i) => i.id === parts[2]);
    if (!item) return sendJson(res, 404, { error: 'item not found' });
    if (!STATUSES.includes(body.status)) {
      return sendJson(res, 400, { error: `status must be one of ${STATUSES.join('/')}` });
    }
    item.status = body.status;
    store.save(db);
    return sendJson(res, 200, item);
  }

  // /api/toggle/:kind/:id   { projectId }   kind = milestones | checklist
  if (req.method === 'PATCH' && parts[1] === 'toggle') {
    const body = await readJson(req);
    const project = findProject(body.projectId);
    const list = project?.[parts[2]];
    const entry = Array.isArray(list) && list.find((e) => e.id === parts[3]);
    if (!entry) return sendJson(res, 404, { error: 'entry not found' });
    entry.done = !entry.done;
    store.save(db);
    return sendJson(res, 200, entry);
  }

  return sendJson(res, 404, { error: 'not found' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    // Static: single-page frontend
    const file = path.join(__dirname, 'public', 'index.html');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(file));
  } catch (err) {
    sendJson(res, 500, { error: String(err.message || err) });
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`BriefBoard running at http://localhost:${PORT}`);
    console.log(
      llmConfigured()
        ? 'LLM enhancement: configured (falls back to rule engine on failure)'
        : 'LLM enhancement: off (rule engine only). Set BRIEFBOARD_LLM_API_KEY to enable.'
    );
  });
}

module.exports = { server, createProject };
