const { LEVELS, TOPICS, DIFFICULTIES, MODES, systemPrompt, summaryPrompt } = require('../lib/prompt.js');

const schema = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    verdict: { type: 'string', enum: ['none', 'correct', 'partial', 'incorrect'] },
    skill: { type: 'string' },
  },
  required: ['reply', 'verdict', 'skill'],
  additionalProperties: false,
};

// The second model is tried if the first is busy, over its free limit or unavailable.
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

function validate(b) {
  if (!b || typeof b !== 'object') return null;
  if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 40) return null;
  if (!LEVELS.includes(b.level) || !TOPICS.includes(b.topic) || !DIFFICULTIES.includes(b.difficulty)) return null;
  if (!Object.hasOwn(MODES, b.mode)) return null;
  if (!Array.isArray(b.messages) || b.messages.length < 1 || b.messages.length > 24) return null;
  for (const m of b.messages) {
    if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || !m.content || m.content.length > 6000) return null;
  }
  const n = b.interviewCount;
  if (!Number.isInteger(n) || n < 0 || n > 5) return null;
  return { ...b, name: b.name.replace(/\s+/g, ' ').trim() };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  const profile = validate(req.body);
  if (!profile) return res.status(400).json({ error: 'The request was not valid.' });
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) return res.status(503).json({ code: 'NO_KEY', error: 'GEMINI_API_KEY is not set on the server.' });

  // Gemini conversations begin with a user turn; long sessions may be trimmed to start on a reply.
  const first = profile.messages.findIndex(m => m.role === 'user');
  if (first < 0) return res.status(400).json({ error: 'The request was not valid.' });

  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: profile.summary === true ? summaryPrompt : systemPrompt(profile) }] },
    contents: profile.messages.slice(first).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: { maxOutputTokens: 8000, responseMimeType: 'application/json', responseJsonSchema: schema },
  });
  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : MODELS;
  const signal = AbortSignal.timeout(50000);

  try {
    let upstream, data;
    for (const model of models) {
      upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        signal,
        body,
      });
      data = await upstream.json();
      if (upstream.ok) break;
      console.error('Gemini error', model, upstream.status, data?.error?.status, data?.error?.message);
      if (![404, 429, 500, 503].includes(upstream.status)) break;
    }
    if (!upstream.ok) {
      const badKey = upstream.status === 401 || /API key/i.test(data?.error?.message || '');
      const error = badKey ? 'The Gemini API key was rejected.'
        : upstream.status === 403 ? 'Google did not allow this key. The project may need verification in Google AI Studio.'
        : upstream.status === 429 ? 'The free AI limit has been reached. Wait a minute and try again.'
        : 'The AI service returned an error. Please try again.';
      return res.status(502).json({ error });
    }
    const text = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    return res.status(200).json(JSON.parse(text));
  } catch (err) {
    console.error('Chat failed', err.name, err.message);
    return res.status(502).json({ error: 'The AI reply could not be completed. Please try again.' });
  }
};
