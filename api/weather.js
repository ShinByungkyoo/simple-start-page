'use strict';

const VALID_UNITS = new Set(['metric', 'imperial', 'standard']);

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const apiKey = (
    process.env.OPENWEATHER_API_KEY ||
    process.env.Openweather_API_Key ||
    ''
  ).trim();

  if (!apiKey || apiKey === 'your_openweather_api_key_here') {
    sendJson(res, 500, {
      error: 'OPENWEATHER_API_KEY 환경변수가 설정되어 있지 않습니다.'
    });
    return;
  }

  let reqUrl;
  try {
    reqUrl = new URL(req.url, 'http://localhost');
  } catch {
    sendJson(res, 400, { error: 'Bad Request' });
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
      sendJson(res, 400, { error: 'Invalid lat/lon coordinates.' });
      return;
    }
    upstreamParams.set('lat', lat.toFixed(3));
    upstreamParams.set('lon', lon.toFixed(3));
  } else if (q) {
    if (q.length > 100) {
      sendJson(res, 400, { error: 'City query is too long.' });
      return;
    }
    upstreamParams.set('q', q);
  } else {
    sendJson(res, 400, {
      error: 'Provide either ?q=<city> or ?lat=<lat>&lon=<lon>.'
    });
    return;
  }

  upstreamParams.set('appid', apiKey);
  const upstreamUrl = `https://api.openweathermap.org/data/2.5/weather?${upstreamParams.toString()}`;

  try {
    const response = await fetch(upstreamUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000)
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const status = response.status === 401 ? 502 : response.status;
      sendJson(res, status, {
        error:
          response.status === 401
            ? 'OpenWeather API 키 인증에 실패했습니다.'
            : (data && data.message) || '날씨 정보를 불러오지 못했습니다.'
      });
      return;
    }

    sendJson(res, 200, data, {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60'
    });
  } catch (err) {
    console.error('[api/weather] Upstream request failed:', err.name || 'Error');
    sendJson(res, 502, { error: 'OpenWeather API에 연결할 수 없습니다.' });
  }
};
