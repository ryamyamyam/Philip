// Story 31.2: POST /food relays one photo request to Google with the Worker's key (token-checked).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { foodRoute, MAX_FOOD_BODY } from '../src/index.js';

const env = { COACH_TOKEN: 'secret-token-123456789012345678901234', GEMINI_API_KEY: 'k' };
const req = (body, auth = `Bearer ${env.COACH_TOKEN}`) =>
  new Request('https://w/food', { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const good = { model: 'gemini-3.1-flash-lite', body: { contents: [{ role: 'user', parts: [{ text: 'x' }] }] } };

describe('/food relay', () => {
  it('needs the pairing token', async () => {
    assert.equal((await foodRoute(req(good, 'Bearer nope'), env, {})).status, 401);
  });
  it('rejects a bad model or body', async () => {
    assert.equal((await foodRoute(req({ ...good, model: '../x' }), env, {})).status, 400);
    assert.equal((await foodRoute(req({ model: good.model, body: {} }), env, {})).status, 400);
  });
  it("forwards to Google with the Worker's key and returns Google's reply as-is", async () => {
    let seen;
    const fake = async (url, init) => {
      seen = { url, key: init.headers['x-goog-api-key'], body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ candidates: [] }), { status: 200 });
    };
    const res = await foodRoute(req(good), env, {}, fake);
    assert.equal(res.status, 200);
    assert.ok(seen.url.includes('/models/gemini-3.1-flash-lite:generateContent'));
    assert.equal(seen.key, 'k');
    assert.deepEqual(seen.body, good.body);
    assert.ok(MAX_FOOD_BODY > 1024 * 1024);
  });
});
