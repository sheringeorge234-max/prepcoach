const test = require('node:test');
const assert = require('node:assert');
const handler = require('../api/chat.js');
const good = { name: 'Asha', level: 'Junior engineer', topic: 'SQL', difficulty: 'Beginner', mode: 'practice',
  interviewCount: 0, messages: [{ role: 'user', content: 'Start' }] };
async function call(body, method = 'POST') {
  const r = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; } };
  await handler({ method, body }, r);
  return r;
}
test('rejects GET and invalid input', async () => {
  assert.equal((await call(good, 'GET')).code, 405);
  for (const bad of [null, {}, { ...good, topic: 'Cooking' }, { ...good, mode: 'constructor' },
    { ...good, messages: [{ role: 'system', content: 'x' }] }]) assert.equal((await call(bad)).code, 400);
});
test('reports a missing key', async () => {
  delete process.env.OPENAI_API_KEY;
  const r = await call(good);
  assert.equal(r.code, 503); assert.equal(r.body.code, 'NO_KEY');
});
test('parses a tutor reply and hides upstream errors', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  console.error = () => {};
  const out = { reply: 'Yes', verdict: 'correct', skill: 'SQL joins' };
  let sent;
  global.fetch = async (_, o) => { sent = JSON.parse(o.body); return { ok: true, json: async () =>
    ({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(out) }] }] }) }; };
  assert.deepEqual((await call(good)).body, out);
  assert.match(sent.instructions, /Topic: SQL/);
  global.fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: { message: 'secret detail' } }) });
  const r = await call(good);
  assert.equal(r.code, 502); assert.doesNotMatch(r.body.error, /secret/);
});
