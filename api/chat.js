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
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(503).json({ code: 'NO_KEY', error: 'OPENAI_API_KEY is not set on the server.' });

  try {
    const upstream = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(50000),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6-luna',
        instructions: profile.summary === true ? summaryPrompt : systemPrompt(profile),
        input: profile.messages.map(({ role, content }) => ({ role, content })),
        max_output_tokens: 4000,
        store: false,
        text: { format: { type: 'json_schema', name: 'tutor_reply', strict: true, schema } },
      }),
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      console.error('OpenAI error', upstream.status, data?.error?.code, data?.error?.message);
      const error = upstream.status === 401 ? 'The OpenAI API key was rejected.'
        : upstream.status === 429 ? 'The OpenAI account has hit a rate limit or has no credit.'
        : 'The AI service returned an error. Check the server logs.';
      return res.status(502).json({ error });
    }
    const text = (data.output || []).filter(o => o.type === 'message')
      .flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('');
    return res.status(200).json(JSON.parse(text));
  } catch (err) {
    console.error('Chat failed', err.name, err.message);
    return res.status(502).json({ error: 'The AI reply could not be completed. Please try again.' });
  }
};
