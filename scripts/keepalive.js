'use strict';

function requiredEnv(env, name) {
  const value = env[name] && String(env[name]).trim();
  if (!value) throw new Error(`missing required environment variable: ${name}`);
  return value;
}

function buildRequest(target, env) {
  env = env || process.env;

  if (target === 'supabase') {
    const baseUrl = requiredEnv(env, 'SUPABASE_URL').replace(/\/+$/, '');
    const anonKey = requiredEnv(env, 'SUPABASE_ANON_KEY');
    return {
      url: `${baseUrl}/rest/v1/user_settings?select=user_id&limit=1`,
      options: {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      },
    };
  }

  if (target === 'render') {
    return {
      url: requiredEnv(env, 'RENDER_HEALTH_URL'),
      options: { headers: { Accept: 'application/json' } },
    };
  }

  throw new Error(`unknown keepalive target: ${target}`);
}

function renderDelay(response, attempt) {
  const fallback = attempt * 30000;
  const value = response?.headers?.get('Retry-After');
  if (!value) return fallback;
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isNaN(delay) ? fallback : Math.max(fallback, delay);
}

async function ping(target, fetchImpl, env, timing) {
  fetchImpl = fetchImpl || globalThis.fetch;
  const sleep = timing?.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const timeout = timing?.timeout || (ms => AbortSignal.timeout(ms));
  const label = target === 'render' || target === 'supabase' ? target : 'unknown';
  let request;
  try {
    request = buildRequest(target, env);
    const url = new URL(request.url);
    if (!['https:', 'http:'].includes(url.protocol) || typeof fetchImpl !== 'function') throw new Error('invalid configuration');
  } catch {
    throw new Error(`${label} keepalive failed: configuration after 0 attempts`);
  }

  // Leave 90s for requests and 40s for setup within the four-minute Render job.
  let remainingSleep = 110000;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const signal = timeout(30000);
    let response, category, retryable = true;
    try {
      response = await fetchImpl(request.url, { ...request.options, signal });
      if (!response.ok) {
        category = `HTTP ${response.status}`;
        retryable = response.status === 408 || response.status === 429 || (response.status >= 500 && response.status < 600);
        if (response.body) await response.body.cancel();
      } else {
        // The same fetch signal bounds the body read as well as the headers.
        const data = await response.json();
        if (target === 'supabase' ? Array.isArray(data) : data?.status === 'ok') {
          return { target, status: response.status, attempts: attempt };
        }
        category = 'invalid JSON response';
      }
    } catch (error) {
      category = signal.aborted || error.name === 'TimeoutError' || error.name === 'AbortError'
        ? 'timeout' : response?.ok ? 'invalid JSON response' : 'network';
    }
    const delay = target === 'render' ? renderDelay(response, attempt) : attempt * 5000;
    if (!retryable || attempt === 3 || delay > remainingSleep) {
      throw new Error(`${label} keepalive failed: ${category} after ${attempt} attempt${attempt === 1 ? '' : 's'}`);
    }
    remainingSleep -= delay;
    await sleep(delay);
  }
}

if (require.main === module) {
  const target = process.argv[2];
  ping(target)
    .then((result) => console.log(`[keepalive] ${result.target} responded with HTTP ${result.status} after ${result.attempts} attempt${result.attempts === 1 ? '' : 's'}`))
    .catch((error) => {
      console.error(`[keepalive] ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = { buildRequest, ping };
