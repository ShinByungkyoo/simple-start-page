'use strict';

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

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readRawJsonBody(req, maxBytes) {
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

async function callOpenRouterModel(apiKey, referer, model, messages) {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': referer,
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
  const content =
    choice && choice.message && typeof choice.message.content === 'string'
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

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const apiKey = (
    process.env.OPENROUTER_API_KEY ||
    process.env.openrouter_api_key ||
    ''
  ).trim();

  if (!apiKey || apiKey === 'your_openrouter_api_key_here') {
    sendJson(res, 500, {
      error: 'OPENROUTER_API_KEY 환경변수가 설정되어 있지 않습니다.'
    });
    return;
  }

  let body;
  if (req.body && typeof req.body === 'object') {
    body = req.body;
  } else if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body);
    } catch {
      sendJson(res, 400, { error: '잘못된 요청 형식입니다.' });
      return;
    }
  } else {
    try {
      body = await readRawJsonBody(req, MAX_CHAT_BODY_BYTES);
    } catch (err) {
      const status = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
      sendJson(res, status, { error: '잘못된 요청 형식입니다.' });
      return;
    }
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
    sendJson(res, 400, { error: '메시지를 입력해 주세요.' });
    return;
  }

  const fullMessages = [
    { role: 'system', content: CHAT_SYSTEM_PROMPT },
    ...sanitizedMessages
  ];

  const referer =
    (req.headers && (req.headers.origin || req.headers.referer)) ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://localhost');

  let lastError = '무료 모델 응답을 받지 못했습니다.';
  for (const model of FREE_CHAT_MODELS) {
    try {
      const result = await callOpenRouterModel(apiKey, referer, model, fullMessages);
      if (result.ok) {
        sendJson(res, 200, { reply: result.reply, model: result.model });
        return;
      }
      if (result.status === 401 || result.status === 403) {
        sendJson(res, 502, {
          error: 'OpenRouter API 키 인증에 실패했습니다.'
        });
        return;
      }
      lastError = result.error;
    } catch (err) {
      lastError = err.name || 'Upstream error';
    }
  }

  console.error('[api/chat] All free models failed:', lastError);
  sendJson(res, 502, {
    error: '현재 무료 모델 요청이 혼잡합니다. 잠시 후 다시 시도해 주세요.'
  });
};
