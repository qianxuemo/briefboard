'use strict';

/** Tiny JSON-file store. Zero dependencies, good enough for an MVP. */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_FILE =
  process.env.BRIEFBOARD_DATA ||
  path.join(__dirname, '..', 'data', 'db.json');

function load() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (parsed && Array.isArray(parsed.projects)) return parsed;
  } catch {
    /* first run or unreadable file -> start empty */
  }
  return { projects: [] };
}

function save(db) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE); // atomic-ish replace
}

const id = () => crypto.randomUUID().slice(0, 8);

module.exports = { load, save, id, DATA_FILE };
