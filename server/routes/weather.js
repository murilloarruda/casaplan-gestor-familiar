const weatherCaches = new Map();
const forecastCaches = new Map();

export function clearWeatherCache(familyId) {
  weatherCaches.delete(familyId);
  for (const k of forecastCaches.keys()) {
    if (k.startsWith(`v2:${familyId}:`)) forecastCaches.delete(k);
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

export function registerWeatherRoutes(app, { pool, authenticate, geocodeCityOpenMeteo }) {
  app.get('/api/weather', authenticate, async (req, res) => {
    let fallbackCity = 'Local';
    try {
      const [rows] = await pool.query(
        `SELECT setting_key, setting_value FROM family_settings WHERE family_id = ? AND setting_key IN ('weather_city','weather_lat','weather_lon')`,
        [req.familyId]
      );
      const cfg = {};
      for (const r of rows) cfg[r.setting_key] = r.setting_value;
      const city = cfg.weather_city || 'São Paulo';
      fallbackCity = city;
      let lat = cfg.weather_lat || '-23.5505';
      let lon = cfg.weather_lon || '-46.6333';

      if (city.toLowerCase() !== 'são paulo' && city.toLowerCase() !== 'sao paulo' && lat === '-23.5505' && lon === '-46.6333') {
        const geo = await geocodeCityOpenMeteo(city);
        if (geo) {
          lat = geo.lat;
          lon = geo.lon;
          await pool.query(
            `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, 'weather_lat', ?), (?, 'weather_lon', ?)
             ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
            [req.familyId, lat, req.familyId, lon]
          ).catch(() => {});
        }
      }

      const cacheKey = `${city}:${lat},${lon}`;
      const existingCache = weatherCaches.get(req.familyId);
      if (existingCache?.data && existingCache.key === cacheKey && Date.now() - existingCache.fetchedAt < 15 * 60 * 1000) {
        return res.json(existingCache.data);
      }

      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status} ao consultar Open-Meteo`);
      const raw = await resp.json();

      const code = raw.current?.weather_code ?? 0;
      const decoded = decodeWeatherCode(code);
      const rainProb = raw.daily?.precipitation_probability_max?.[0] ?? 0;

      const payload = {
        city,
        temperature: Math.round(raw.current?.temperature_2m ?? 22),
        tempMax: Math.round(raw.daily?.temperature_2m_max?.[0] ?? 26),
        tempMin: Math.round(raw.daily?.temperature_2m_min?.[0] ?? 16),
        rainProbability: rainProb,
        condition: decoded.label,
        icon: decoded.icon,
        rainAlert: decoded.rainAlert || rainProb >= 50,
      };

      weatherCaches.set(req.familyId, { key: cacheKey, fetchedAt: Date.now(), data: payload });
      res.json(payload);
    } catch (err) {
      console.warn('[Weather] Falha ao buscar clima:', err?.message || err);
      const stale = weatherCaches.get(req.familyId);
      if (stale?.data) {
        return res.json(stale.data);
      }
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
      const [rows] = await pool.query(
        `SELECT setting_key, setting_value FROM family_settings WHERE family_id = ? AND setting_key IN ('weather_city','weather_lat','weather_lon')`,
        [req.familyId]
      );
      const cfg = {};
      for (const r of rows) cfg[r.setting_key] = r.setting_value;

      let city = String(req.query?.city || cfg.weather_city || 'São Paulo').trim();
      let lat = cfg.weather_lat || '-23.5505';
      let lon = cfg.weather_lon || '-46.6333';

      if (req.query?.city) {
        const geo = await geocodeCityOpenMeteo(city);
        if (geo) {
          city = geo.name;
          lat = geo.lat;
          lon = geo.lon;
        }
      } else if (city.toLowerCase() !== 'são paulo' && city.toLowerCase() !== 'sao paulo' && lat === '-23.5505' && lon === '-46.6333') {
        const geo = await geocodeCityOpenMeteo(city);
        if (geo) {
          city = geo.name;
          lat = geo.lat;
          lon = geo.lon;
        }
      }

      const cacheKey = `v2:${req.familyId}:${city}:${lat},${lon}`;
      const cached = forecastCaches.get(cacheKey);
      if (cached && Date.now() - cached.fetchedAt < 15 * 60 * 1000) {
        return res.json(cached.data);
      }

      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,precipitation&hourly=temperature_2m,precipitation_probability,precipitation,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=7`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status} ao buscar previsão.`);
      const raw = await resp.json();

      const curCode = raw.current?.weather_code ?? 0;
      const curDecoded = decodeWeatherCode(curCode);

      const nowIsoHour = new Date().toISOString().slice(0, 13);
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

      const payload = {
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

      forecastCaches.set(cacheKey, { fetchedAt: Date.now(), data: payload });
      res.json(payload);
    } catch (err) {
      res.status(502).json({ error: err.message || 'Erro ao buscar previsão do tempo.' });
    }
  });

  app.put('/api/weather/city', authenticate, async (req, res) => {
    try {
      if (req.userRole === 'tablet') {
        return res.status(403).json({ error: 'Use a conta de um adulto para alterar a cidade da casa.' });
      }
      const rawCity = String(req.body?.city || '').trim();
      if (!rawCity) return res.status(400).json({ error: 'Informe o nome da cidade.' });
      const geo = await geocodeCityOpenMeteo(rawCity);
      if (!geo) {
        return res.status(404).json({ error: `Cidade "${rawCity}" não encontrada.` });
      }

      const pairs = [
        ['weather_city', geo.name],
        ['weather_lat', geo.lat],
        ['weather_lon', geo.lon],
      ];
      for (const [k, v] of pairs) {
        await pool.query(
          `INSERT INTO family_settings (family_id, setting_key, setting_value) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [req.familyId, k, v]
        );
      }
      clearWeatherCache(req.familyId);
      res.json({ ok: true, city: geo.name, lat: geo.lat, lon: geo.lon });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
