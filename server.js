'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = __dirname;
const ENV_PATH = path.join(ROOT_DIR, '.env');

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnv(ENV_PATH);

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;
const API_KEY = (
  process.env.OPENWEATHER_API_KEY ||
  process.env.Openweather_API_Key ||
  ''
).trim();
const OPENROUTER_API_KEY = (
  process.env.OPENROUTER_API_KEY ||
  process.env.openrouter_api_key ||
  ''
).trim();

// Curated free text models on OpenRouter (fallback order if a provider is rate-limited)
const FREE_CHAT_MODELS = [
  'baidu/ernie-5.5-flash-preview:free',
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'openrouter/free'
];

const CHAT_SYSTEM_PROMPT =
  '당신은 개인 시작페이지에 내장된 친절하고 간결한 AI 어시스턴트입니다. 기본적으로 한국어로 명확하고 읽기 쉽게 답변하세요.';
const MAX_CHAT_BODY_BYTES = 64 * 1024;

// Allowlist of static files that may be served to the browser.
// Secrets (.env), server code, and dotfiles are never exposed.
const STATIC_FILES = new Map([
  ['/', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/index.html', { file: 'index.html', type: 'text/html; charset=utf-8' }],
  ['/style.css', { file: 'style.css', type: 'text/css; charset=utf-8' }],
  ['/app.js', { file: 'app.js', type: 'application/javascript; charset=utf-8' }]
]);

const VALID_UNITS = new Set(['metric', 'imperial', 'standard']);
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const weatherCache = new Map();

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

const API_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type'
};

function serveStatic(res, pathname) {
  const entry = STATIC_FILES.get(pathname);
  if (!entry) {
    res.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end('Not Found');
    return;
  }

  const filePath = path.join(ROOT_DIR, entry.file);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }
    res.writeHead(200, {
      'Content-Type': entry.type,
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(data);
  });
}

async function handleWeatherProxy(reqUrl, res) {
  if (!API_KEY || API_KEY === 'your_openweather_api_key_here') {
    sendJson(
      res,
      500,
      { error: 'Server configuration error: OPENWEATHER_API_KEY is not set in .env.' },
      API_CORS_HEADERS
    );
    return;
  }

  const q = (reqUrl.searchParams.get('q') || '').trim();
  const latRaw = reqUrl.searchParams.get('lat');
  const lonRaw = reqUrl.searchParams.get('lon');
  const unitsParam = (reqUrl.searchParams.get('units') || 'metric').trim();
  const langParam = (reqUrl.searchParams.get('lang') || 'kr').trim();

  const units = VALID_UNITS.has(unitsParam) ? unitsParam : 'metric';
  const lang = /^[a-zA-Z_-]{2,10}$/.test(langParam) ? langParam : 'kr';

  const upstreamParams = new URLSearchParams({ units, lang });
  let cacheKey = '';

  if (latRaw !== null && lonRaw !== null) {
    const lat = Number(latRaw);
    const lon = Number(lonRaw);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      sendJson(res, 400, { error: 'Invalid lat/lon coordinates.' }, API_CORS_HEADERS);
      return;
    }
    const roundedLat = lat.toFixed(3);
    const roundedLon = lon.toFixed(3);
    upstreamParams.set('lat', roundedLat);
    upstreamParams.set('lon', roundedLon);
    cacheKey = `geo:${roundedLat},${roundedLon}:${units}:${lang}`;
  } else if (q) {
    if (q.length > 100) {
      sendJson(res, 400, { error: 'City query is too long.' }, API_CORS_HEADERS);
      return;
    }
    upstreamParams.set('q', q);
    cacheKey = `city:${q.toLowerCase()}:${units}:${lang}`;
  } else {
    sendJson(
      res,
      400,
      { error: 'Provide either ?q=<city> or ?lat=<lat>&lon=<lon>.' },
      API_CORS_HEADERS
    );
    return;
  }

  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    sendJson(res, 200, cached.data, API_CORS_HEADERS);
    return;
  }

  // Inject API key only on the server side; never log or return this URL.
  upstreamParams.set('appid', API_KEY);
  const upstreamUrl = `https://api.openweathermap.org/data/2.5/weather?${upstreamParams.toString()}`;

  try {
    const response = await fetch(upstreamUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000)
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const status = response.status === 401 ? 502 : response.status;
      sendJson(
        res,
        status,
        {
          error:
            response.status === 401
              ? 'OpenWeather API authentication failed. Check OPENWEATHER_API_KEY in .env.'
              : (data && data.message) || 'Failed to fetch weather data.'
        },
        API_CORS_HEADERS
      );
      return;
    }

    weatherCache.set(cacheKey, {
      data,
      expiresAt: Date.now() + CACHE_TTL_MS
    });

    sendJson(res, 200, data, API_CORS_HEADERS);
  } catch (err) {
    console.error('[weather-proxy] Upstream request failed:', err.name || 'Error');
    sendJson(res, 502, { error: 'Unable to reach OpenWeather API.' }, API_CORS_HEADERS);
  }
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', () => reject(new Error('READ_ERROR')));
  });
}

async function callOpenRouterModel(model, messages) {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': `http://${HOST}:${PORT}`,
      'X-Title': '2026 Simple Start Page'
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 900,
      temperature: 0.7
    }),
    signal: AbortSignal.timeout(25000)
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const errMsg = (data && data.error && data.error.message) || `HTTP ${response.status}`;
    return { ok: false, status: response.status, error: errMsg };
  }

  const choice = data && Array.isArray(data.choices) ? data.choices[0] : null;
  const content = choice && choice.message && typeof choice.message.content === 'string'
    ? choice.message.content.trim()
    : '';

  if (!content) {
    return { ok: false, status: 502, error: 'Empty response from model.' };
  }

  return {
    ok: true,
    reply: content,
    model: (data && data.model) || model
  };
}

async function handleChatProxy(req, res) {
  if (!OPENROUTER_API_KEY || OPENROUTER_API_KEY === 'your_openrouter_api_key_here') {
    sendJson(
      res,
      500,
      { error: 'OPENROUTER_API_KEY가 .env에 설정되어 있지 않습니다.' },
      API_CORS_HEADERS
    );
    return;
  }

  let body;
  try {
    body = await readJsonBody(req, MAX_CHAT_BODY_BYTES);
  } catch (err) {
    const status = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
    sendJson(res, status, { error: '잘못된 요청 형식입니다.' }, API_CORS_HEADERS);
    return;
  }

  const rawMessages = Array.isArray(body && body.messages) ? body.messages : [];
  const sanitizedMessages = rawMessages
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .slice(-20)
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, 4000)
    }));

  if (sanitizedMessages.length === 0) {
    sendJson(res, 400, { error: '메시지를 입력해 주세요.' }, API_CORS_HEADERS);
    return;
  }

  const fullMessages = [
    { role: 'system', content: CHAT_SYSTEM_PROMPT },
    ...sanitizedMessages
  ];

  let lastError = '무료 모델 응답을 받지 못했습니다.';
  for (const model of FREE_CHAT_MODELS) {
    try {
      const result = await callOpenRouterModel(model, fullMessages);
      if (result.ok) {
        sendJson(
          res,
          200,
          { reply: result.reply, model: result.model },
          API_CORS_HEADERS
        );
        return;
      }
      if (result.status === 401 || result.status === 403) {
        sendJson(
          res,
          502,
          { error: 'OpenRouter API 키 인증에 실패했습니다. .env를 확인해 주세요.' },
          API_CORS_HEADERS
        );
        return;
      }
      lastError = result.error;
    } catch (err) {
      lastError = err.name || 'Upstream error';
    }
  }

  console.error('[chat-proxy] All free models failed:', lastError);
  sendJson(
    res,
    502,
    { error: '현재 무료 모델 요청이 혼잡합니다. 잠시 후 다시 시도해 주세요.' },
    API_CORS_HEADERS
  );
}

const server = http.createServer((req, res) => {
  let reqUrl;
  try {
    reqUrl = new URL(req.url, `http://${HOST}:${PORT}`);
  } catch {
    sendJson(res, 400, { error: 'Bad Request' });
    return;
  }

  if (
    req.method === 'OPTIONS' &&
    (reqUrl.pathname === '/api/weather' || reqUrl.pathname === '/api/chat')
  ) {
    res.writeHead(204, API_CORS_HEADERS);
    res.end();
    return;
  }

  if (reqUrl.pathname === '/api/chat') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method Not Allowed' }, API_CORS_HEADERS);
      return;
    }
    handleChatProxy(req, res);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  if (reqUrl.pathname === '/api/weather') {
    handleWeatherProxy(reqUrl, res);
    return;
  }

  serveStatic(res, reqUrl.pathname);
});

server.listen(PORT, HOST, () => {
  const weatherStatus = API_KEY ? 'loaded' : 'MISSING';
  const routerStatus = OPENROUTER_API_KEY ? 'loaded' : 'MISSING';
  console.log(
    `Server running at http://${HOST}:${PORT} (OPENWEATHER: ${weatherStatus}, OPENROUTER: ${routerStatus})`
  );
});
