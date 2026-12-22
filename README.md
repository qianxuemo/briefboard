# BriefBoard

**Vague client briefs in — structured requirements, milestones, and an acceptance checklist out.**

Built for [ForgeHacks December 2026](https://forgehacks-december-2026.devpost.com/)
(Education & Access / Social Good & Community / Open Innovation).

## The problem

Student freelancers and small teams lose money and sleep to one thing: the
client's brief was vague. "Make a small tool, kind of urgent, it should
handle sign-ups and stuff." Work starts on assumptions, the client expected
something else, and the result is rework, scope creep, and payment disputes.

Professional agencies solve this with a written scope confirmation before
building. Students rarely do — writing one from a messy chat message takes
time and experience they may not have yet.

## The solution

Paste the client's message exactly as received. BriefBoard:

1. **Splits** it into individual requirement items (lines, bullets, sentences).
2. **Classifies** each item as **Feature / Data / Delivery / Acceptance / Risk**
   and guesses a priority (high / medium / low) from wording like "must",
   "urgent", "nice to have" — in English and Chinese.
3. **Generates milestones** (scope confirmation → core features → data &
   integrations → acceptance review → delivery), including only the stages
   the brief actually needs, with due dates.
4. **Builds an acceptance checklist** from the brief's acceptance items plus
   universal checks (written sign-off, high-priority items matched, source
   handed over).
5. **Exports a Markdown brief-confirmation sheet** you send back to the
   client: "Please confirm this scope, or mark what should change. Work
   outside this list will be quoted separately." That one message prevents
   most disputes.

The board view tracks every item through To do → In progress → In review →
Done; the list view groups by category. Milestones and checklist entries
are checkable, with a progress bar for acceptance.

## How the "AI" works (honestly)

BriefBoard does **not** train or run a model of its own.

- **Default: an offline rule engine** (`lib/parser.js`). Deterministic
  keyword classification (EN + ZH), sentence splitting, and templates.
  It works with no account, no key, and no network — important for students
  who can't pay for API credits.
- **Optional: bring your own LLM key.** If `BRIEFBOARD_LLM_API_KEY` is set,
  the server asks an OpenAI-compatible chat API to structure the brief,
  validates/sanitizes the response, and **falls back to the rule engine on
  any error or timeout**. The UI badge shows which engine is active, and
  each project records which engine produced it.

## Run it

Requirements: Node.js ≥ 18. **Zero dependencies** — nothing to install.

```bash
node server.js
# open http://localhost:3000
```

Click **Load sample** for a one-click demo project (a deliberately vague
campus sign-up tool brief), or paste your own client message.

Optional configuration via environment variables:

| Variable | Purpose | Default |
|---|---|---|
| `PORT` | HTTP port | `3000` |
| `BRIEFBOARD_DATA` | JSON data file path | `./data/db.json` |
| `BRIEFBOARD_LLM_API_KEY` | Enable LLM structuring | _(unset = rules only)_ |
| `BRIEFBOARD_LLM_ENDPOINT` | OpenAI-compatible endpoint | `https://api.openai.com/v1/chat/completions` |
| `BRIEFBOARD_LLM_MODEL` | Model name | `gpt-4o-mini` |

Never commit an API key; pass it through the environment only.

## Tests

```bash
npm test        # node --test, no dependencies
```

Covers classification (EN/ZH), splitting/dedup, priorities, milestone
generation, the acceptance checklist, LLM fallback behavior, and Markdown
export.

## Tech stack

- Node.js standard library only (`node:http`, `node:fs`, `node:crypto`)
- Single-page frontend in vanilla HTML/CSS/JS (`public/index.html`)
- Persistence: one local JSON file, written atomically
- No build step, no database, no accounts

## Project layout

```
server.js          HTTP server + JSON API
lib/parser.js      rule engine: split, classify, milestones, checklist
lib/llm.js         optional LLM structuring with rule fallback
lib/export.js      Markdown brief-confirmation export
lib/store.js       JSON-file persistence
lib/sample.js      one-click demo brief
public/index.html  board + list UI
test/              node:test suite
```

## Screenshots

<!-- TODO before submission: add screenshots of (1) board view with the sample
     project, (2) list-by-category view, (3) exported Markdown sheet.
     Suggested files: docs/board.png, docs/list.png, docs/export.png -->

## Roadmap

- Drag-and-drop between board columns
- Per-item comments and client-facing read-only share link
- Quote estimation from item count/priority
- More languages in the rule engine

## License

MIT — see [LICENSE](LICENSE).
