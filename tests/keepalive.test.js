const test = require('node:test');
const assert = require('node:assert/strict');

const { buildRequest, ping } = require('../scripts/keepalive.js');

test('builds a Supabase REST keepalive request with the anon key', () => {
  const request = buildRequest('supabase', {
    SUPABASE_URL: 'https://demo.supabase.co/',
    SUPABASE_ANON_KEY: 'anon-test-key',
  });

  assert.deepEqual(request, {
    url: 'https://demo.supabase.co/rest/v1/user_settings?select=user_id&limit=1',
    options: {
      headers: {
        apikey: 'anon-test-key',
        Authorization: 'Bearer anon-test-key',
      },
    },
  });
});

test('builds a Render health request from the configured public URL', () => {
  const request = buildRequest('render', {
    RENDER_HEALTH_URL: 'https://anime.example.com/health',
  });

  assert.deepEqual(request, {
    url: 'https://anime.example.com/health',
    options: { headers: { Accept: 'application/json' } },
  });
});

const env = {
  RENDER_HEALTH_URL: 'https://anime.example.com/health',
  SUPABASE_URL: 'https://demo.supabase.co',
  SUPABASE_ANON_KEY: 'anon-secret-never-log',
};
const response = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
function timing() {
  const delays = [], timeouts = [], signals = [];
  return {
    delays, timeouts, signals,
    sleep: async ms => { delays.push(ms); },
    timeout: ms => { timeouts.push(ms); const signal = new AbortController().signal; signals.push(signal); return signal; },
  };
}

test('accepts only the Render health object or a Supabase JSON array', async () => {
  assert.deepEqual(await ping('render', async () => response(200, { status: 'ok' }), env, timing()), { target: 'render', status: 200, attempts: 1 });
  assert.deepEqual(await ping('supabase', async () => response(200, []), env, timing()), { target: 'supabase', status: 200, attempts: 1 });
});

test('retries HTTP 200 HTML and invalid JSON contracts rather than accepting cold-start pages', async () => {
  for (const [target, invalid] of [['render', []], ['render', { status: 'starting' }], ['supabase', { status: 'ok' }], ['supabase', null]]) {
    let calls = 0;
    const clock = timing();
    const result = await ping(target, async () => response(200, ++calls === 1 ? invalid : target === 'render' ? { status: 'ok' } : []), env, clock);
    assert.equal(result.attempts, 2);
    assert.deepEqual(clock.delays, [target === 'render' ? 30000 : 5000]);
  }
  let calls = 0;
  const result = await ping('render', async () => ++calls === 1
    ? { ok: true, status: 200, json: async () => { throw new SyntaxError('<html>cold-start secret</html>'); } }
    : response(200, { status: 'ok' }), env, timing());
  assert.equal(result.attempts, 2);
});

test('recovers from transient HTTP statuses with a bounded retry delay', async () => {
  for (const status of [408, 429, 500, 503]) {
    let calls = 0;
    const clock = timing();
    const result = await ping('render', async () => ++calls === 1 ? response(status) : response(200, { status: 'ok' }), env, clock);
    assert.equal(result.attempts, 2);
    assert.deepEqual(clock.delays, [30000]);
  }
});

test('recovers from network errors without logging arbitrary exception text', async () => {
  let calls = 0;
  const clock = timing();
  const result = await ping('render', async () => { if (++calls === 1) throw new Error('remote secret'); return response(200, { status: 'ok' }); }, env, clock);
  assert.equal(result.attempts, 2);
  assert.deepEqual(clock.delays, [30000]);
});

test('permanent HTTP failures including 401 and 403 fail on the first attempt without reading their body', async () => {
  for (const status of [400, 401, 403, 404]) {
    let calls = 0;
    const clock = timing();
    await assert.rejects(ping('supabase', async () => {
      calls++;
      return { ok: false, status, json: async () => { throw new Error('must not read remote error body'); } };
    }, env, clock), new RegExp(`supabase keepalive failed: HTTP ${status} after 1 attempt`));
    assert.equal(calls, 1);
    assert.deepEqual(clock.delays, []);
  }
});

test('Render respects Retry-After and recovers from rate limiting and unavailability', async () => {
  const clock = timing();
  const replies = [
    new Response(null, { status: 429, headers: { 'Retry-After': '45' } }),
    new Response(null, { status: 503 }),
    response(200, { status: 'ok' }),
  ];
  const result = await ping('render', async () => replies.shift(), env, clock);
  assert.equal(result.attempts, 3);
  assert.deepEqual(clock.delays, [45000, 60000]);
});

test('Render fails rather than retrying earlier than a long Retry-After allows', async () => {
  const clock = timing();
  await assert.rejects(ping('render', async () => new Response(null, {
    status: 429, headers: { 'Retry-After': '300' },
  }), env, clock), /HTTP 429 after 1 attempt/);
  assert.deepEqual(clock.delays, []);
});

test('exhausts after three attempts with sanitized failure text', async () => {
  let calls = 0;
  const clock = timing();
  await assert.rejects(ping('render', async () => { calls++; return response(503, { error: 'remote secret' }); }, env, clock), /^Error: render keepalive failed: HTTP 503 after 3 attempts$/);
  assert.equal(calls, 3);
  assert.deepEqual(clock.delays, [30000, 60000]);
  await assert.rejects(ping('supabase', async () => { throw new Error('anon-secret-never-log remote secret'); }, env, timing()), /^Error: supabase keepalive failed: network after 3 attempts$/);
  await assert.rejects(ping('render', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('remote secret'); } }), env, timing()), /^Error: render keepalive failed: invalid JSON response after 3 attempts$/);
});

test('supplies a distinct native 30-second timeout signal for every attempt', async () => {
  const clock = timing();
  const passed = [];
  let calls = 0;
  await ping('render', async (_, options) => { passed.push(options.signal); return response(++calls === 1 ? 503 : 200, { status: 'ok' }); }, env, clock);
  assert.deepEqual(clock.timeouts, [30000, 30000]);
  assert.deepEqual(passed, clock.signals);
  assert(passed.every(signal => signal instanceof AbortSignal));
  assert.notEqual(passed[0], passed[1]);
});

test('uses a native timeout signal without test timing hooks', async () => {
  const result = await ping('render', async (_, { signal }) => {
    assert(signal instanceof AbortSignal);
    assert.equal(signal.aborted, false);
    return response(200, { status: 'ok' });
  }, env);
  assert.equal(result.attempts, 1);
});

test('recovers after a timeout without waiting real retry durations in tests', async () => {
  let calls = 0;
  const clock = timing();
  const result = await ping('render', async () => {
    if (++calls === 1) throw new DOMException('remote secret', 'TimeoutError');
    return response(200, { status: 'ok' });
  }, env, clock);
  assert.equal(result.attempts, 2);
  assert.deepEqual(clock.delays, [30000]);
});

test('the per-attempt timeout remains effective while reading a successful response body', async () => {
  const clock = timing();
  clock.timeout = ms => {
    clock.timeouts.push(ms);
    const controller = new AbortController();
    setImmediate(() => controller.abort(new DOMException('do not log secret', 'TimeoutError')));
    return controller.signal;
  };
  let reads = 0;
  await assert.rejects(ping('render', async (_, { signal }) => ({
    ok: true, status: 200,
    json: () => new Promise((resolve, reject) => {
      reads++;
      if (signal.aborted) reject(signal.reason);
      else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  }), env, clock), /^Error: render keepalive failed: timeout after 3 attempts$/);
  assert.equal(reads, 3);
  assert.deepEqual(clock.timeouts, [30000, 30000, 30000]);
  assert.deepEqual(clock.delays, [30000, 60000]);
});

test('configuration failures happen before any network attempt', async () => {
  let calls = 0;
  await assert.rejects(ping('render', async () => { calls++; }, { RENDER_HEALTH_URL: 'invalid-url' }, timing()), /render keepalive failed: configuration after 0 attempts/);
  await assert.rejects(ping('supabase', async () => { calls++; }, { SUPABASE_URL: 'https://demo.supabase.co' }, timing()), /supabase keepalive failed: configuration after 0 attempts/);
  assert.equal(calls, 0);
});
