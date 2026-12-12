// Local AI reviewer. Talks to llama.cpp (llama-server) on the same PC.
// No cloud. The model reads a document and returns candidate findings, but a
// finding is kept only when its quote really exists in the document text.

const BASE = (process.env.RAQIB_AI_URL || 'http://127.0.0.1:8080').replace(/\/$/, '');
const MODEL = process.env.RAQIB_AI_MODEL || 'local';
const CHUNK_CHARS = Number(process.env.RAQIB_AI_CHUNK || 2600);
const OVERLAP = 200;
const CATEGORIES = ['privacy', 'infosec', 'aml', 'bribery', 'contracts', 'labor', 'tax', 'records'];
const SEVERITIES = ['critical', 'high', 'medium', 'low'];

const SYSTEM = `You are a Saudi compliance reviewer. You read one part of a company document and you list the compliance risks in it.

Allowed category values: privacy, infosec, aml, bribery, contracts, labor, tax, records.
Allowed severity values: critical, high, medium, low.

Answer with JSON only, in this shape:
{"findings":[{"category":"privacy","severity":"high","title_ar":"عنوان قصير","title_en":"short title","quote":"exact words copied from the document","why_ar":"سبب الخطر في جملة واحدة","action_ar":"الإجراء المطلوب في جملة واحدة"}]}

Rules:
- "quote" must be copied word for word from the document text. Never write a quote that is not in the text.
- Report a risk only when the text really shows it. Do not guess.
- At most 4 findings. If there is no risk, answer {"findings":[]}.
- Use Arabic for title_ar, why_ar, action_ar. Keep title_en short.`;

export async function aiStatus() {
  try {
    const res = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return { up: false, url: BASE, error: `health ${res.status}` };
    const body = await res.json().catch(() => ({}));
    return { up: body.status === 'ok', url: BASE, model: MODEL, detail: body };
  } catch (err) {
    return { up: false, url: BASE, error: err.message };
  }
}

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function splitChunks(text) {
  const clean = String(text || '').replace(/\r/g, '');
  if (clean.length <= CHUNK_CHARS) return [clean];
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + CHUNK_CHARS);
    if (end < clean.length) {
      const cut = clean.lastIndexOf('\n', end);
      if (cut > start + CHUNK_CHARS * 0.6) end = cut;
    }
    chunks.push(clean.slice(start, end));
    if (end >= clean.length) break;
    start = Math.max(end - OVERLAP, start + 1);
  }
  return chunks;
}

function parseJson(raw) {
  const text = String(raw || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  try { return JSON.parse(body); } catch { /* try to find the object */ }
  const first = body.indexOf('{');
  const last = body.lastIndexOf('}');
  if (first !== -1 && last > first) {
    try { return JSON.parse(body.slice(first, last + 1)); } catch { /* give up */ }
  }
  return null;
}

async function callModel(promptText, { maxTokens = 700 } = {}) {
  const started = Date.now();
  const res = await fetch(`${BASE}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({
      model: MODEL,
      temperature: 0,
      top_p: 0.9,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: promptText },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Model error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const usage = data.usage || {};
  return {
    content: data.choices?.[0]?.message?.content || '',
    ms: Date.now() - started,
    promptTokens: usage.prompt_tokens || 0,
    completionTokens: usage.completion_tokens || 0,
  };
}

// Runs the model over one document. Only grounded findings come back.
export async function reviewText(text, { title = '', sourceType = 'document' } = {}) {
  const chunks = splitChunks(text);
  const kept = [];
  const seen = new Set();
  const stats = {
    chunks: chunks.length,
    invalidJson: 0,
    droppedUngrounded: 0,
    droppedInvalid: 0,
    modelFindings: 0,
    promptTokens: 0,
    completionTokens: 0,
    ms: 0,
  };

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    if (normalize(chunk).length < 40) continue;
    const prompt = `Document title: ${title || '(none)'}\nDocument type: ${sourceType}\nPart ${i + 1} of ${chunks.length}\n\nDocument text:\n"""\n${chunk}\n"""`;
    const out = await callModel(prompt);
    stats.ms += out.ms;
    stats.promptTokens += out.promptTokens;
    stats.completionTokens += out.completionTokens;

    const parsed = parseJson(out.content);
    if (!parsed || !Array.isArray(parsed.findings)) { stats.invalidJson += 1; continue; }

    for (const raw of parsed.findings.slice(0, 4)) {
      stats.modelFindings += 1;
      const category = String(raw.category || '').toLowerCase().trim();
      const severity = String(raw.severity || '').toLowerCase().trim();
      const quote = String(raw.quote || '').trim();
      if (!CATEGORIES.includes(category) || !SEVERITIES.includes(severity) || quote.length < 12) {
        stats.droppedInvalid += 1;
        continue;
      }
      // Grounding: the quote must exist in the document part we sent.
      if (!normalize(chunk).includes(normalize(quote))) {
        stats.droppedUngrounded += 1;
        continue;
      }
      const key = `${category}|${normalize(quote).slice(0, 80)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push({
        category,
        severity,
        title_ar: String(raw.title_ar || '').slice(0, 120) || 'خطر محتمل',
        title_en: String(raw.title_en || '').slice(0, 120) || 'Potential risk',
        description_ar: String(raw.why_ar || '').slice(0, 400),
        recommendation_ar: String(raw.action_ar || '').slice(0, 400),
        evidence: quote.slice(0, 320),
        match: quote.slice(0, 120),
        part: i + 1,
      });
    }
  }

  return { findings: kept, stats };
}

export function aiConfig() {
  return { url: BASE, model: MODEL, chunkChars: CHUNK_CHARS };
}
