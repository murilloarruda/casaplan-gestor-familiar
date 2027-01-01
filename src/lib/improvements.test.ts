import { describe, expect, it, vi } from 'vitest';
import { parseCsvStatement } from '@/components/finance/CsvImportDialog';
import { parseNaturalCommand } from '@/lib/jarvis-parser';
// @ts-expect-error JS route module
import { decodeWeatherCode, normalizeMetNoData, registerWeatherRoutes } from '../../server/routes/weather.js';
// @ts-expect-error JS route module
import { registerJarvisRoutes } from '../../server/routes/jarvis.js';

describe('parseCsvStatement', () => {
  it('interpreta CSV brasileiro com ponto e vírgula, DD/MM/YYYY e moeda BR', () => {
    const csv = [
      'Data;Descrição;Valor',
      '15/12/2026;Supermercado Pão de Açúcar;345,90',
      '16/12/2026;Posto Shell;1.200,50',
    ].join('\n');

    const rows = parseCsvStatement(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: '2026-12-15',
      title: 'Supermercado Pão de Açúcar',
      amount: 345.9,
      selected: true,
    });
    expect(rows[1]).toMatchObject({
      date: '2026-12-16',
      title: 'Posto Shell',
      amount: 1200.5,
    });
  });

  it('interpreta CSV padrão americano com vírgula e valores negativos', () => {
    const csv = [
      'date,title,amount',
      '2026-12-20,Uber Viagem,-32.50',
    ].join('\n');

    const rows = parseCsvStatement(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      date: '2026-12-20',
      title: 'Uber Viagem',
      amount: 32.5,
    });
  });
});

describe('server/routes/weather.js', () => {
  it('decodifica códigos WMO e normaliza dados do MET Norway', () => {
    expect(decodeWeatherCode(0)).toEqual({ label: 'Céu limpo', icon: 'sun', rainAlert: false });
    expect(decodeWeatherCode(63)).toEqual({ label: 'Chuva prevista', icon: 'rain', rainAlert: true });
    expect(decodeWeatherCode(95)).toEqual({ label: 'Tempestade', icon: 'storm', rainAlert: true });

    const normalized = normalizeMetNoData('São Paulo', {
      properties: {
        timeseries: [
          {
            time: '2027-01-01T15:00:00Z',
            data: {
              instant: { details: { air_temperature: 25.4, relative_humidity: 72, wind_speed: 3 } },
              next_1_hours: { summary: { symbol_code: 'lightrain' }, details: { precipitation_amount: 1.4 } },
            },
          },
        ],
      },
    });
    expect(normalized.provider).toBe('MET Norway');
    expect(normalized.city).toBe('São Paulo');
    expect(normalized.current.temperature).toBe(25);
    expect(normalized.current.windSpeedKmh).toBe(11);
    expect(normalized.hourly).toHaveLength(1);
    expect(normalized.daily).toHaveLength(1);
  });

  it('isola consultas por familyId e bloqueia conta tablet em PUT /api/weather/city', async () => {
    const handlers: Record<string, any> = {};
    const mockApp = {
      get: (p: string, _auth: any, fn: any) => { handlers[`GET ${p}`] = fn; },
      post: (p: string, _auth: any, fn: any) => { handlers[`POST ${p}`] = fn; },
      put: (p: string, _auth: any, fn: any) => { handlers[`PUT ${p}`] = fn; },
      delete: (p: string, _auth: any, fn: any) => { handlers[`DELETE ${p}`] = fn; },
    };
    const mockPool = {
      query: vi.fn().mockResolvedValue([[]]),
    };

    registerWeatherRoutes(mockApp, {
      pool: mockPool,
      authenticate: (_req: any, _res: any, next: any) => next(),
      geocodeCityOpenMeteo: vi.fn().mockResolvedValue({ name: 'Campinas', lat: '-22.9', lon: '-47.0' }),
    });

    const resTablet = {
      statusCode: 200,
      body: null as any,
      status(code: number) { this.statusCode = code; return this; },
      json(data: any) { this.body = data; return this; },
    };
    await handlers['PUT /api/weather/city']({ userRole: 'tablet', familyId: 'fam-1', body: { city: 'Campinas' } }, resTablet);
    expect(resTablet.statusCode).toBe(403);

    const resAdult = {
      statusCode: 200,
      body: null as any,
      status(code: number) { this.statusCode = code; return this; },
      json(data: any) { this.body = data; return this; },
    };
    await handlers['PUT /api/weather/city']({ userRole: 'adult', familyId: 'fam-xyz', body: { city: 'Campinas' } }, resAdult);
    expect(resAdult.body).toMatchObject({ ok: true, city: 'Campinas' });
    expect(mockPool.query).toHaveBeenCalledWith(expect.any(String), ['fam-xyz', 'weather_city', 'Campinas']);
  });
});

describe('parseNaturalCommand (JARVIS)', () => {
  it('detecta compras, despesas, receitas, tarefas e recados', () => {
    expect(parseNaturalCommand('Comprar leite e pão')).toMatchObject({
      mode: 'shopping',
      directShoppingItem: 'leite e pão',
    });
    expect(parseNaturalCommand('Gastei 145,90 no mercado')).toMatchObject({
      mode: 'expense',
      amount: '145.90',
      alreadyPaid: true,
    });
    expect(parseNaturalCommand('Recebi 3500 salário')).toMatchObject({
      mode: 'income',
      amount: '3500',
    });
    expect(parseNaturalCommand('Tarefa: tirar o lixo')).toMatchObject({
      mode: 'task',
      title: 'tirar o lixo',
    });
    expect(parseNaturalCommand('Recado: levar guarda-chuva')).toMatchObject({
      mode: 'note',
      title: 'levar guarda-chuva',
    });
  });

  it('bloqueia despesas/receitas quando allowFinance é false', () => {
    const parsed = parseNaturalCommand('Gastei 50 na padaria', { allowFinance: false });
    expect(parsed.mode).toBe('event');
  });
});

describe('server/routes/jarvis.js', () => {
  it('responde perguntas sobre gastos do mês filtrando estritamente por familyId', async () => {
    const handlers: Record<string, any> = {};
    const mockApp = {
      get: (p: string, _auth: any, fn: any) => { handlers[`GET ${p}`] = fn; },
    };
    const mockPool = {
      query: vi.fn().mockResolvedValue([
        [
          { amount: 150, category_name: 'Mercado', title: 'Compras semana' },
          { amount: 50, category_name: 'Farmácia', title: 'Remédio' },
        ],
      ]),
    };

    registerJarvisRoutes(mockApp, {
      pool: mockPool,
      authenticate: (_req: any, _res: any, next: any) => next(),
    });

    const res = {
      body: null as any,
      json(data: any) { this.body = data; return this; },
      status() { return this; },
    };

    await handlers['GET /api/jarvis/ask']({ familyId: 'fam-99', query: { q: 'Quanto gastei em mercado?' } }, res);
    expect(mockPool.query).toHaveBeenCalledWith(expect.any(String), ['fam-99', expect.any(String)]);
    expect(res.body.answer).toContain('150');
    expect(res.body.actionTo).toBe('/financas');
  });
});
