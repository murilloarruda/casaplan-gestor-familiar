import crypto from 'crypto';

const weatherCaches = new Map();
const forecastCaches = new Map();

export function clearWeatherCache(familyId) {
  weatherCaches.delete(familyId);
  for (const k of forecastCaches.keys()) {
    if (k.startsWith(`v3:${familyId}:`)) forecastCaches.delete(k);
  }
}

export function decodeWeatherCode(code) {
  if (code === 0) return { label: 'Céu limpo', icon: 'sun', rainAlert: false };
  if ([1, 2, 3].includes(code)) return { label: 'Parcialmente nublado', icon: 'cloud', rainAlert: false };
  if ([45, 48].includes(code)) return { label: 'Neblina', icon: 'cloud', rainAlert: false };
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return { label: 'Chuva prevista', icon: 'rain', rainAlert: true };
  if ([95, 96, 99].includes(code)) return { label: 'Tempestade', icon: 'storm', rainAlert: true };
  return { label: 'Tempo estável', icon: 'cloud', rainAlert: false };
}

function decodeMetSymbol(symbolCode = '') {
  const s = String(symbolCode).toLowerCase();
  if (s.includes('thunder')) return { label: 'Tempestade', icon: 'storm', rainAlert: true, prob: 85 };
  if (s.includes('heavyrain') || s.includes('rain')) return { label: 'Chuva prevista', icon: 'rain', rainAlert: true, prob: 70 };
  if (s.includes('sleet') || s.includes('shower')) return { label: 'Pancadas de chuva', icon: 'rain', rainAlert: true, prob: 55 };
  if (s.includes('clearsky') || s.includes('fair')) return { label: 'Céu limpo', icon: 'sun', rainAlert: false, prob: 5 };
  if (s.includes('partlycloudy')) return { label: 'Parcialmente nublado', icon: 'cloud', rainAlert: false, prob: 15 };
  if (s.includes('fog')) return { label: 'Neblina', icon: 'cloud', rainAlert: false, prob: 15 };
  return { label: 'Nublado', icon: 'cloud', rainAlert: false, prob: 20 };
}

function toBrParts(isoUtc) {
  const dt = new Date(isoUtc);
  // Converte para fuso horário de Brasília (-03:00) de forma determinística
  const br = new Date(dt.getTime() - 3 * 60 * 60 * 1000);
  const iso = br.toISOString();
  return {
    date: iso.slice(0, 10),
    hour: iso.slice(11, 16),
    time: iso.slice(0, 16),
  };
}

async function fetchFromOpenMeteo(city, lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,precipitation&hourly=temperature_2m,precipitation_probability,precipitation,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=7`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(5500) });
  if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
  const raw = await resp.json();

  const curCode = raw.current?.weather_code ?? 0;
  const curDecoded = decodeWeatherCode(curCode);

  const nowIsoHour = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 13);
  const hourlyTimes = raw.hourly?.time || [];
  let startIdx = hourlyTimes.findIndex((t) => String(t).slice(0, 13) >= nowIsoHour);
  if (startIdx < 0) startIdx = 0;

  const hourly = [];
  for (let i = startIdx; i < Math.min(hourlyTimes.length, startIdx + 24); i++) {
    const dec = decodeWeatherCode(raw.hourly?.weather_code?.[i] ?? 0);
    hourly.push({
      time: hourlyTimes[i],
      hour: String(hourlyTimes[i]).slice(11, 16),
      temperature: Math.round(raw.hourly?.temperature_2m?.[i] ?? 0),
      rainProbability: raw.hourly?.precipitation_probability?.[i] ?? 0,
      precipitationMm: Number((raw.hourly?.precipitation?.[i] ?? 0).toFixed(1)),
      windSpeedKmh: Math.round(raw.hourly?.wind_speed_10m?.[i] ?? 0),
      humidity: Math.round(raw.hourly?.relative_humidity_2m?.[i] ?? 0),
      condition: dec.label,
      icon: dec.icon,
    });
  }

  const dailyTimes = raw.daily?.time || [];
  const daily = dailyTimes.map((dt, idx) => {
    const dec = decodeWeatherCode(raw.daily?.weather_code?.[idx] ?? 0);
    return {
      date: dt,
      tempMax: Math.round(raw.daily?.temperature_2m_max?.[idx] ?? 0),
      tempMin: Math.round(raw.daily?.temperature_2m_min?.[idx] ?? 0),
      rainProbability: raw.daily?.precipitation_probability_max?.[idx] ?? 0,
      rainSumMm: Number((raw.daily?.precipitation_sum?.[idx] ?? 0).toFixed(1)),
      uvMax: Number((raw.daily?.uv_index_max?.[idx] ?? 0).toFixed(1)),
      sunrise: raw.daily?.sunrise?.[idx] ? String(raw.daily.sunrise[idx]).slice(11, 16) : null,
      sunset: raw.daily?.sunset?.[idx] ? String(raw.daily.sunset[idx]).slice(11, 16) : null,
      condition: dec.label,
      icon: dec.icon,
    };
  });

  return {
    provider: 'Open-Meteo',
    city,
    current: {
      temperature: Math.round(raw.current?.temperature_2m ?? 0),
      apparentTemperature: Math.round(raw.current?.apparent_temperature ?? 0),
      humidity: Math.round(raw.current?.relative_humidity_2m ?? 0),
      windSpeedKmh: Math.round(raw.current?.wind_speed_10m ?? 0),
      precipitationMm: Number((raw.current?.precipitation ?? 0).toFixed(1)),
      condition: curDecoded.label,
      icon: curDecoded.icon,
      rainAlert: curDecoded.rainAlert || (daily[0]?.rainProbability ?? 0) >= 50,
    },
    hourly,
    daily,
  };
}

export function normalizeMetNoData(city, raw) {
  const series = raw?.properties?.timeseries || [];
  if (!series.length) throw new Error('MET Norway sem dados horários');

  const first = series[0];
  const inst = first.data?.instant?.details || {};
  const firstSym =
    first.data?.next_1_hours?.summary?.symbol_code ||
    first.data?.next_6_hours?.summary?.symbol_code ||
    '';
  const curDec = decodeMetSymbol(firstSym);

  const hourly = series.slice(0, 24).map((pt) => {
    const d = pt.data?.instant?.details || {};
    const n1 = pt.data?.next_1_hours || pt.data?.next_6_hours || {};
    const sym = n1.summary?.symbol_code || '';
    const dec = decodeMetSymbol(sym);
    const precip = Number(n1.details?.precipitation_amount ?? 0);
    const prob = precip >= 1 ? Math.max(dec.prob, 80) : precip > 0 ? Math.max(dec.prob, 55) : dec.prob;
    const br = toBrParts(pt.time);
    return {
      time: br.time,
      hour: br.hour,
      temperature: Math.round(d.air_temperature ?? 0),
      rainProbability: prob,
      precipitationMm: Number(precip.toFixed(1)),
      windSpeedKmh: Math.round((d.wind_speed ?? 0) * 3.6),
      humidity: Math.round(d.relative_humidity ?? 0),
      condition: dec.label,
      icon: dec.icon,
    };
  });

  const byDate = new Map();
  for (const pt of series) {
    const br = toBrParts(pt.time);
    const d = pt.data?.instant?.details || {};
    const n1 = pt.data?.next_1_hours || pt.data?.next_6_hours || {};
    const sym = n1.summary?.symbol_code || '';
    const dec = decodeMetSymbol(sym);
    const precip = Number(n1.details?.precipitation_amount ?? 0);
    const temp = Math.round(d.air_temperature ?? 0);

    const cur = byDate.get(br.date) || {
      date: br.date,
      tempMax: temp,
      tempMin: temp,
      rainProbability: dec.prob,
      rainSumMm: 0,
      uvMax: 0,
      sunrise: null,
      sunset: null,
      condition: dec.label,
      icon: dec.icon,
    };
    if (temp > cur.tempMax) cur.tempMax = temp;
    if (temp < cur.tempMin) cur.tempMin = temp;
    if (dec.prob > cur.rainProbability) {
      cur.rainProbability = dec.prob;
      cur.condition = dec.label;
      cur.icon = dec.icon;
    }
    cur.rainSumMm = Number((cur.rainSumMm + precip).toFixed(1));
    byDate.set(br.date, cur);
  }

  const daily = Array.from(byDate.values()).slice(0, 7);
  const curTemp = Math.round(inst.air_temperature ?? 0);
  const curPrecip = Number((first.data?.next_1_hours?.details?.precipitation_amount ?? 0).toFixed(1));

  return {
    provider: 'MET Norway',
    city,
    current: {
      temperature: curTemp,
      apparentTemperature: curTemp,
      humidity: Math.round(inst.relative_humidity ?? 0),
      windSpeedKmh: Math.round((inst.wind_speed ?? 0) * 3.6),
      precipitationMm: curPrecip,
      condition: curDec.label,
      icon: curDec.icon,
      rainAlert: curDec.rainAlert || (daily[0]?.rainProbability ?? 0) >= 50,
    },
    hourly,
    daily,
  };
}

async function fetchFromMetNo(city, lat, lon) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${encodeURIComponent(Number(lat).toFixed(4))}&lon=${encodeURIComponent(Number(lon).toFixed(4))}`;
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'CasaPlan/1.0 (https://casa.enfplus.com.br)' },
    signal: AbortSignal.timeout(6500),
  });
  if (!resp.ok) throw new Error(`MET Norway HTTP ${resp.status}`);
  const raw = await resp.json();
  return normalizeMetNoData(city, raw);
}

async function fetchFromWttrIn(city, lat, lon) {
  const url = `https://wttr.in/${encodeURIComponent(`${lat},${lon}`)}?format=j1`;
  const resp = await fetch(url, { signal: AbortSignal.timeout(6500) });
  if (!resp.ok) throw new Error(`wttr.in HTTP ${resp.status}`);
  const raw = await resp.json();

  const cc = raw.current_condition?.[0] || {};
  const days = raw.weather || [];
  if (!days.length) throw new Error('wttr.in sem previsão');

  const hourly = [];
  for (const day of days.slice(0, 2)) {
    for (const h of day.hourly || []) {
      const hh = String(Math.floor(Number(h.time || 0) / 100)).padStart(2, '0');
      const rainProb = Number(h.chanceofrain || 0);
      hourly.push({
        time: `${day.date}T${hh}:00`,
        hour: `${hh}:00`,
        temperature: Math.round(Number(h.tempC || 0)),
        rainProbability: rainProb,
        precipitationMm: Number(Number(h.precipMM || 0).toFixed(1)),
        windSpeedKmh: Math.round(Number(h.windspeedKmph || 0)),
        humidity: Math.round(Number(h.humidity || 0)),
        condition: rainProb >= 50 ? 'Chuva prevista' : 'Parcialmente nublado',
        icon: rainProb >= 50 ? 'rain' : 'cloud',
      });
    }
  }

  const daily = days.map((d) => {
    const maxProb = Math.max(...(d.hourly || []).map((h) => Number(h.chanceofrain || 0)), 0);
    const sumMm = (d.hourly || []).reduce((s, h) => s + Number(h.precipMM || 0), 0);
    return {
      date: d.date,
      tempMax: Math.round(Number(d.maxtempC || 0)),
      tempMin: Math.round(Number(d.mintempC || 0)),
      rainProbability: maxProb,
      rainSumMm: Number(sumMm.toFixed(1)),
      uvMax: Number(d.uvIndex || 0),
      sunrise: null,
      sunset: null,
      condition: maxProb >= 50 ? 'Chuva prevista' : 'Tempo estável',
      icon: maxProb >= 50 ? 'rain' : 'sun',
    };
  });

  const curRainProb = daily[0]?.rainProbability ?? 0;
  return {
    provider: 'wttr.in',
    city,
    current: {
      temperature: Math.round(Number(cc.temp_C || 0)),
      apparentTemperature: Math.round(Number(cc.FeelsLikeC || cc.temp_C || 0)),
      humidity: Math.round(Number(cc.humidity || 0)),
      windSpeedKmh: Math.round(Number(cc.windspeedKmph || 0)),
      precipitationMm: Number(Number(cc.precipMM || 0).toFixed(1)),
      condition: curRainProb >= 50 ? 'Chuva prevista' : 'Tempo estável',
      icon: curRainProb >= 50 ? 'rain' : 'cloud',
      rainAlert: curRainProb >= 50,
    },
    hourly: hourly.slice(0, 24),
    daily,
  };
}

async function fetchUnifiedForecast({ pool, familyId, city, lat, lon }) {
  const cacheKey = `v3:${familyId}:${city}:${lat},${lon}`;
  const memCached = forecastCaches.get(cacheKey);
  if (memCached && Date.now() - memCached.fetchedAt < 15 * 60 * 1000) {
    return memCached.data;
  }

  const providers = [
    () => fetchFromOpenMeteo(city, lat, lon),
    () => fetchFromMetNo(city, lat, lon),
    () => fetchFromWttrIn(city, lat, lon),
  ];

  let result = null;
  const errors = [];
  for (const run of providers) {
    try {
      result = await run();
      break;
    } catch (err) {
      errors.push(err?.message || String(err));
    }
  }

  if (result) {
    forecastCaches.set(cacheKey, { fetchedAt: Date.now(), data: result });
    await pool
      .query(
        `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'weather_last_snapshot', ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [familyId, JSON.stringify({ savedAt: Date.now(), data: result })]
      )
      .catch(() => {});
    return result;
  }

  console.warn('[Weather] Todos os provedores falharam:', errors.join(' | '));
  if (memCached?.data) return memCached.data;

  const [[snapRow]] = await pool
    .query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'weather_last_snapshot'`,
      [familyId]
    )
    .catch(() => [[]]);
  if (snapRow?.setting_value) {
    try {
      const parsed = JSON.parse(snapRow.setting_value);
      if (parsed?.data) return parsed.data;
    } catch {
      // ignore invalid snapshot
    }
  }

  throw new Error('Serviços meteorológicos temporariamente indisponíveis.');
}

async function resolveFamilyLocation(pool, familyId, geocodeCityOpenMeteo, queryCity = '') {
  const [rows] = await pool.query(
    `SELECT setting_key, setting_value FROM family_settings WHERE family_id = ? AND setting_key IN ('weather_city','weather_lat','weather_lon')`,
    [familyId]
  );
  const cfg = {};
  for (const r of rows) cfg[r.setting_key] = r.setting_value;

  let city = String(queryCity || cfg.weather_city || 'São Paulo').trim();
  let lat = cfg.weather_lat || '-23.5505';
  let lon = cfg.weather_lon || '-46.6333';

  if (queryCity) {
    const geo = await geocodeCityOpenMeteo(city).catch(() => null);
    if (geo) {
      city = geo.name;
      lat = geo.lat;
      lon = geo.lon;
    }
  } else if (city.toLowerCase() !== 'são paulo' && city.toLowerCase() !== 'sao paulo' && lat === '-23.5505' && lon === '-46.6333') {
    const geo = await geocodeCityOpenMeteo(city).catch(() => null);
    if (geo) {
      city = geo.name;
      lat = geo.lat;
      lon = geo.lon;
      await pool
        .query(
          `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'weather_lat', ?), (?, 'weather_lon', ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [familyId, lat, familyId, lon]
        )
        .catch(() => {});
    }
  }

  return { city, lat, lon };
}

async function getSavedExtraLocations(pool, familyId) {
  const [[row]] = await pool
    .query(
      `SELECT setting_value FROM family_settings WHERE family_id = ? AND setting_key = 'weather_extra_locations'`,
      [familyId]
    )
    .catch(() => [[]]);
  if (!row?.setting_value) return [];
  try {
    const parsed = JSON.parse(row.setting_value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveExtraLocations(pool, familyId, list) {
  await pool.query(
    `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'weather_extra_locations', ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [familyId, JSON.stringify(list)]
  );
}

export function registerWeatherRoutes(app, { pool, authenticate, geocodeCityOpenMeteo }) {
  app.get('/api/weather', authenticate, async (req, res) => {
    let fallbackCity = 'São Paulo';
    try {
      const loc = await resolveFamilyLocation(pool, req.familyId, geocodeCityOpenMeteo);
      fallbackCity = loc.city;

      const cacheKey = `${loc.city}:${loc.lat},${loc.lon}`;
      const existingCache = weatherCaches.get(req.familyId);
      if (existingCache?.data && existingCache.key === cacheKey && Date.now() - existingCache.fetchedAt < 15 * 60 * 1000) {
        return res.json(existingCache.data);
      }

      const forecast = await fetchUnifiedForecast({ pool, familyId: req.familyId, ...loc });
      const today = forecast.daily?.[0];
      const payload = {
        city: forecast.city,
        temperature: forecast.current.temperature,
        tempMax: today?.tempMax ?? forecast.current.temperature,
        tempMin: today?.tempMin ?? forecast.current.temperature,
        rainProbability: today?.rainProbability ?? 0,
        condition: forecast.current.condition,
        icon: forecast.current.icon,
        rainAlert: forecast.current.rainAlert,
      };

      weatherCaches.set(req.familyId, { key: cacheKey, fetchedAt: Date.now(), data: payload });
      res.json(payload);
    } catch (err) {
      console.warn('[Weather] Falha ao buscar resumo:', err?.message || err);
      const stale = weatherCaches.get(req.familyId);
      if (stale?.data) return res.json(stale.data);
      res.json({
        city: fallbackCity,
        temperature: null,
        tempMax: null,
        tempMin: null,
        rainProbability: 0,
        condition: 'Clima indisponível',
        icon: 'cloud',
        rainAlert: false,
      });
    }
  });

  app.get('/api/weather/forecast', authenticate, async (req, res) => {
    try {
      let loc;
      if (req.query?.lat && req.query?.lon) {
        loc = {
          city: String(req.query?.label || req.query?.city || 'Local').trim(),
          lat: String(req.query.lat),
          lon: String(req.query.lon),
        };
      } else {
        loc = await resolveFamilyLocation(
          pool,
          req.familyId,
          geocodeCityOpenMeteo,
          String(req.query?.city || '')
        );
      }
      const forecast = await fetchUnifiedForecast({ pool, familyId: req.familyId, ...loc });
      res.json(forecast);
    } catch (err) {
      res.status(502).json({ error: err.message || 'Erro ao buscar previsão do tempo.' });
    }
  });

  app.get('/api/weather/locations', authenticate, async (req, res) => {
    try {
      const saved = await getSavedExtraLocations(pool, req.familyId);
      const enriched = await Promise.all(
        saved.map(async (item) => {
          try {
            const fc = await fetchUnifiedForecast({
              pool,
              familyId: req.familyId,
              city: item.name,
              lat: item.lat,
              lon: item.lon,
            });
            const today = fc.daily?.[0];
            const rainHour = (fc.hourly || []).find((h) => h.rainProbability >= 40 || (h.precipitationMm ?? 0) > 0);
            return {
              ...item,
              provider: fc.provider,
              temperature: fc.current.temperature,
              tempMin: today?.tempMin ?? fc.current.temperature,
              tempMax: today?.tempMax ?? fc.current.temperature,
              rainProbability: today?.rainProbability ?? 0,
              condition: fc.current.condition,
              icon: fc.current.icon,
              rainAlert: fc.current.rainAlert,
              nextRainHour: rainHour?.hour || null,
            };
          } catch {
            return {
              ...item,
              temperature: null,
              tempMin: null,
              tempMax: null,
              rainProbability: 0,
              condition: 'Indisponível',
              icon: 'cloud',
              rainAlert: false,
              nextRainHour: null,
            };
          }
        })
      );
      res.json({ locations: enriched });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/weather/search', authenticate, async (req, res) => {
    try {
      const q = String(req.query?.q || '').trim();
      if (q.length < 2) return res.json({ results: [] });

      try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=pt&format=json`;
        const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (resp.ok) {
          const raw = await resp.json();
          const results = (raw?.results || []).map((r) => {
            const parts = [r.name, r.admin1, r.country].filter(Boolean);
            return {
              name: r.name,
              state: r.admin1 || '',
              country: r.country || '',
              lat: String(r.latitude),
              lon: String(r.longitude),
              displayLabel: parts.join(', '),
            };
          });
          if (results.length > 0) return res.json({ results });
        }
      } catch {
        // fallback para Nominatim abaixo
      }

      const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=6&addressdetails=1`;
      const nomResp = await fetch(nomUrl, {
        headers: { 'User-Agent': 'CasaPlan/1.0 (https://casa.enfplus.com.br)' },
        signal: AbortSignal.timeout(5000),
      });
      if (!nomResp.ok) return res.json({ results: [] });
      const nomRaw = await nomResp.json();
      const results = (nomRaw || []).map((r) => ({
        name: r.name || String(r.display_name || q).split(',')[0].trim(),
        state: r.address?.state || '',
        country: r.address?.country || '',
        lat: String(r.lat),
        lon: String(r.lon),
        displayLabel: r.display_name || q,
      }));
      res.json({ results });
    } catch {
      res.json({ results: [] });
    }
  });

  app.post('/api/weather/locations', authenticate, async (req, res) => {
    try {
      if (req.userRole === 'tablet') {
        return res.status(403).json({ error: 'Use a conta de um adulto para gerenciar localidades.' });
      }
      const rawCity = String(req.body?.city || '').trim();
      const customLabel = String(req.body?.label || '').trim();
      const rawLat = req.body?.lat ? String(req.body.lat).trim() : '';
      const rawLon = req.body?.lon ? String(req.body.lon).trim() : '';

      let resolvedName = customLabel || rawCity;
      let lat = rawLat;
      let lon = rawLon;

      if (!lat || !lon) {
        if (!rawCity) return res.status(400).json({ error: 'Informe o nome da cidade.' });
        const geo = await geocodeCityOpenMeteo(rawCity);
        if (!geo) {
          return res.status(404).json({ error: `Cidade "${rawCity}" não encontrada.` });
        }
        resolvedName = customLabel || geo.name;
        lat = geo.lat;
        lon = geo.lon;
      }

      if (!resolvedName) return res.status(400).json({ error: 'Informe o nome da localidade.' });

      const saved = await getSavedExtraLocations(pool, req.familyId);
      if (saved.some((s) => s.name.toLowerCase() === resolvedName.toLowerCase() && s.lat === lat && s.lon === lon)) {
        return res.status(400).json({ error: `${resolvedName} já está salva nas suas localidades.` });
      }
      const nextItem = { id: crypto.randomUUID(), name: resolvedName, lat, lon };
      const updated = [...saved, nextItem].slice(0, 8);
      await saveExtraLocations(pool, req.familyId, updated);
      res.json({ ok: true, location: nextItem, locations: updated });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/weather/locations/:id', authenticate, async (req, res) => {
    try {
      if (req.userRole === 'tablet') {
        return res.status(403).json({ error: 'Use a conta de um adulto para editar localidades.' });
      }
      const nextName = String(req.body?.name || '').trim();
      if (!nextName) return res.status(400).json({ error: 'Informe o nome da localidade.' });

      const saved = await getSavedExtraLocations(pool, req.familyId);
      const idx = saved.findIndex((s) => s.id === req.params.id);
      if (idx < 0) return res.status(404).json({ error: 'Localidade não encontrada.' });

      saved[idx] = {
        ...saved[idx],
        name: nextName,
        ...(req.body?.lat && req.body?.lon ? { lat: String(req.body.lat), lon: String(req.body.lon) } : {}),
      };
      await saveExtraLocations(pool, req.familyId, saved);
      clearWeatherCache(req.familyId);
      res.json({ ok: true, location: saved[idx], locations: saved });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/weather/locations/:id', authenticate, async (req, res) => {
    try {
      if (req.userRole === 'tablet') {
        return res.status(403).json({ error: 'Use a conta de um adulto para gerenciar localidades.' });
      }
      const saved = await getSavedExtraLocations(pool, req.familyId);
      const updated = saved.filter((s) => s.id !== req.params.id);
      await saveExtraLocations(pool, req.familyId, updated);
      res.json({ ok: true, locations: updated });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/weather/city', authenticate, async (req, res) => {
    try {
      if (req.userRole === 'tablet') {
        return res.status(403).json({ error: 'Use a conta de um adulto para alterar a cidade da casa.' });
      }
      const rawCity = String(req.body?.city || '').trim();
      const customLabel = String(req.body?.label || '').trim();
      const rawLat = req.body?.lat ? String(req.body.lat).trim() : '';
      const rawLon = req.body?.lon ? String(req.body.lon).trim() : '';

      let finalName = customLabel || rawCity;
      let lat = rawLat;
      let lon = rawLon;

      if (!lat || !lon) {
        if (!rawCity) return res.status(400).json({ error: 'Informe o nome da cidade.' });
        const geo = await geocodeCityOpenMeteo(rawCity);
        if (!geo) {
          return res.status(404).json({ error: `Cidade "${rawCity}" não encontrada.` });
        }
        finalName = customLabel || geo.name;
        lat = geo.lat;
        lon = geo.lon;
      }

      if (!finalName) return res.status(400).json({ error: 'Informe o nome da cidade.' });

      const pairs = [
        ['weather_city', finalName],
        ['weather_lat', lat],
        ['weather_lon', lon],
      ];
      for (const [k, v] of pairs) {
        await pool.query(
          `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [req.familyId, k, v]
        );
      }
      clearWeatherCache(req.familyId);
      res.json({ ok: true, city: finalName, lat, lon });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
