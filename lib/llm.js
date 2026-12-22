'use strict';

/**
 * Optional LLM enhancement.
 *
 * BriefBoard works fully offline with the rule engine in parser.js.
 * If you configure an OpenAI-compatible chat API via environment variables,
 * the server will ask the model to structure the brief and will fall back
 * to the rule engine on any error, timeout, or malformed response.
 *
 *   BRIEFBOARD_LLM_API_KEY   API key (never hard-code it)
 *   BRIEFBOARD_LLM_ENDPOINT  default: https://api.openai.com/v1/chat/completions
 *   BRIEFBOARD_LLM_MODEL     default: gpt-4o-mini
 */

const { CATEGORIES } = require('./parser');

function llmConfigured(env = process.env) {
  return Boolean(env.BRIEFBOARD_LLM_API_KEY);
}

const SYSTEM_PROMPT = [
  'You structure vague freelance client briefs into requirement items.',
  `Reply with ONLY a JSON array. Each element: {"title": string, "category": one of ${CATEGORIES.join('/')}, "priority": "high"|"medium"|"low"}.`,
  'Keep titles faithful to the client wording. Do not invent requirements.',
].join(' ');

function sanitizeItems(parsed) {
  if (!Array.isArray(parsed)) return null;
  const items = parsed
    .filter((i) => i && typeof i.title === 'string' && i.title.trim())
    .map((i) => ({
      title: i.title.trim().slice(0, 140),
      category: CATEGORIES.includes(i.category) ? i.category : 'Feature',
      priority: ['high', 'medium', 'low'].includes(i.priority) ? i.priority : 'medium',
    }));
  return items.length ? items : null;
}

/**
 * Try the LLM; resolve to sanitized items, or null to signal fallback.
 * Never throws.
 */
async function parseWithLlm(rawText, env = process.env, fetchFn = globalThis.fetch) {
  if (!llmConfigured(env) || typeof fetchFn !== 'function') return null;
  const endpoint = env.BRIEFBOARD_LLM_ENDPOINT || 'https://api.openai.com/v1/chat/completions';
  const model = env.BRIEFBOARD_LLM_MODEL || 'gpt-4o-mini';
  try {
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.BRIEFBOARD_LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: String(rawText || '') },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || '';
    const jsonText = content.replace(/^```(?:json)?|```$/g, '').trim();
    return sanitizeItems(JSON.parse(jsonText));
  } catch {
    return null; // any failure -> rule engine fallback
  }
}

module.exports = { llmConfigured, parseWithLlm, sanitizeItems };
