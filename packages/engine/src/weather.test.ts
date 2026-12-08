import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MIN_REVIEWS,
  WEATHER_TIMEZONE,
  buildOpenMeteoForecastUrl,
  classifyWeatherObservation,
  describeWmoCode,
  evaluate,
  reasonsFor,
  resolveOpenMeteoWeather,
  shortWhy,
  type Context,
  type Dish,
  type OpenMeteoForecastPayload,
} from './index';

// Real Open-Meteo fixture captured 2026-12-08 for Hanoi (21.0285, 105.8542), Asia/Bangkok.
const REAL_HANOI_2026_12_07_FIXTURE: OpenMeteoForecastPayload = {
  timezone: 'Asia/Bangkok',
  utc_offset_seconds: 25200,
  current: {
    time: '2026-12-07T17:00',
    temperature_2m: 28.2,
    weather_code: 1,
    precipitation: 0,
  },
  hourly: {
    time: [
      '2026-12-07T15:00',
      '2026-12-07T16:00',
      '2026-12-07T17:00',
      '2026-12-07T18:00',
      '2026-12-07T19:00',
      '2026-12-07T20:00',
    ],
    temperature_2m: [30.9, 30.1, 28.2, 26.9, 26.8, 25.7],
    weather_code: [2, 2, 1, 1, 0, 0],
    precipitation: [0, 0, 0, 0, 0, 0],
    precipitation_probability: [0, 0, 0, 0, 0, 0],
  },
};

// Real Open-Meteo fixture captured 2026-12-08 for TP.HCM Q7 (10.731, 106.708), Asia/Bangkok.
const REAL_HCMC_Q7_FIXTURE: OpenMeteoForecastPayload = {
  timezone: 'Asia/Bangkok',
  utc_offset_seconds: 25200,
  current: {
    time: '2026-12-08T11:00',
    temperature_2m: 31.4,
    weather_code: 51,
    precipitation: 0.03,
  },
  hourly: {
    time: [
      '2026-12-07T16:00',
      '2026-12-07T17:00',
      '2026-12-07T18:00',
      '2026-12-08T11:00',
      '2026-12-08T13:00',
      '2026-12-08T14:00',
      '2026-12-08T17:00',
    ],
    temperature_2m: [30.4, 29.6, 28.5, 31.4, 32.7, 29.4, 29.7],
    weather_code: [51, 51, 0, 51, 3, 95, 3],
    precipitation: [0.4, 0.1, 0, 0.1, 0, 1.6, 0],
    precipitation_probability: [51, 42, 26, 29, 49, 66, 75],
  },
};

const sampleDish = (id: string, temp: Dish['temp'] = 'nong'): Dish => ({
  id,
  name: id,
  meals: ['trua', 'toi'],
  temp,
  veg: false,
  avoid: [],
  restaurant: { name: 'Quán Test', rating: 4.5, reviewCount: 120, distanceM: 350 },
});

const sampleContext = (overrides: Partial<Context> = {}): Context => ({
  dishes: [sampleDish('bunmangvit', 'nong'), sampleDish('bunbo', 'mat')],
  meal: 'trua',
  weather: 'mat',
  lunar: 'thuong',
  settings: { avoid: [], window: 7, minRating: 4, minReviews: DEFAULT_MIN_REVIEWS },
  history: [],
  anchors: { home: 'Nhà', work: 'Nhà' },
  ...overrides,
});

describe('WMO weather classification & Open-Meteo resolver (L2/L4)', () => {
  it('builds Open-Meteo forecast URL with Asia/Bangkok timezone and current + hourly params', () => {
    const url = buildOpenMeteoForecastUrl('21.029', '105.854');
    expect(url.searchParams.get('timezone')).toBe(WEATHER_TIMEZONE);
    expect(url.searchParams.get('current')).toBe('temperature_2m,weather_code,precipitation');
    expect(url.searchParams.get('hourly')).toBe(
      'temperature_2m,weather_code,precipitation,precipitation_probability',
    );
    expect(url.searchParams.get('forecast_days')).toBe('2');
  });

  it.each([
    [0, 'nang', 'Nắng', 'mat', 30, 0],
    [0, 'nang', 'Nắng', 'nong', 34, 0],
    [1, 'it_may', 'Ít mây', 'mat', 28, 0],
    [2, 'co_may', 'Có mây', 'mat', 29, 0],
    [3, 'nhieu_may', 'Nhiều mây', 'mat', 27, 0],
    [45, 'suong_mu', 'Sương mù', 'mat', 20, 0],
    [48, 'suong_mu', 'Sương mù', 'mat', 19, 0],
    [51, 'mua_phun', 'Mưa phùn', 'mua', 26, 0.2],
    [53, 'mua_phun', 'Mưa phùn', 'mua', 25, 0.5],
    [55, 'mua_phun', 'Mưa phùn', 'mua', 24, 1.0],
    [61, 'mua', 'Mưa', 'mua', 25, 0.6],
    [63, 'mua', 'Mưa', 'mua', 24, 2.5],
    [65, 'mua', 'Mưa', 'mua', 23, 8.0],
    [80, 'mua_rao', 'Mưa rào', 'mua', 27, 1.2],
    [81, 'mua_rao', 'Mưa rào', 'mua', 26, 4.0],
    [82, 'mua_rao', 'Mưa rào', 'mua', 25, 10.0],
    [95, 'dong', 'Dông', 'mua', 26, 3.0],
    [96, 'dong', 'Dông', 'mua', 25, 5.0],
    [99, 'dong', 'Dông', 'mua', 24, 12.0],
  ] as const)(
    'maps WMO code %i accurately (%s -> %s / %s)',
    (code, condition, label, weather, temperature, precipitation) => {
      const descriptor = describeWmoCode(code);
      expect(descriptor).not.toBeNull();
      const result = classifyWeatherObservation({
        code,
        temperature,
        precipitation,
        mode: 'current',
        observedAt: '17:00',
      });
      expect(result.fallback).toBe(false);
      expect(result.condition).toBe(condition);
      expect(result.label).toBe(label);
      expect(result.weather).toBe(weather);
      expect(result.temperature).toBe(temperature);
      expect(result.observedAt).toBe('17:00');
    },
  );

  it('requires precipitation > 0 for current rain and downgrades dry rain codes', () => {
    for (const code of [51, 53, 61, 80, 95]) {
      const dryCool = classifyWeatherObservation({
        code,
        temperature: 29.8,
        precipitation: 0,
        mode: 'current',
      });
      expect(dryCool.weather).toBe('mat');
      expect(dryCool.label).toBe('Có mây');
      expect(dryCool.label).not.toContain('Mưa');

      const dryHot = classifyWeatherObservation({
        code,
        temperature: 34,
        precipitation: 0,
        mode: 'current',
      });
      expect(dryHot.weather).toBe('nong');
      expect(dryHot.label).toBe('Nắng');
    }
  });

  it('requires rain WMO code AND (precipitation > 0 OR probability >= 60%) for future hourly meals', () => {
    const lowProbDry = classifyWeatherObservation({
      code: 51,
      temperature: 29.8,
      precipitation: 0,
      precipitationProbability: 59,
      mode: 'hourly',
      observedAt: '17:00',
    });
    expect(lowProbDry.weather).toBe('mat');
    expect(lowProbDry.label).toBe('Có mây');

    const highProbDry = classifyWeatherObservation({
      code: 51,
      temperature: 29.8,
      precipitation: 0,
      precipitationProbability: 60,
      mode: 'hourly',
      observedAt: '17:00',
    });
    expect(highProbDry.weather).toBe('mua');
    expect(highProbDry.label).toBe('Mưa phùn');

    const positivePrecipLowProb = classifyWeatherObservation({
      code: 80,
      temperature: 28,
      precipitation: 0.4,
      precipitationProbability: 25,
      mode: 'hourly',
      observedAt: '18:00',
    });
    expect(positivePrecipLowProb.weather).toBe('mua');
    expect(positivePrecipLowProb.label).toBe('Mưa rào');

    // Non-rain WMO code with high probability (75%) must NOT be classified as rain.
    const cloudyHighProb = classifyWeatherObservation({
      code: 3,
      temperature: 29.7,
      precipitation: 0,
      precipitationProbability: 75,
      mode: 'hourly',
      observedAt: '17:00',
    });
    expect(cloudyHighProb.weather).toBe('mat');
    expect(cloudyHighProb.label).toBe('Nhiều mây');
  });

  it('indexes future meal hour accurately across Asia/Bangkok (UTC+7) vs GMT (UTC+0)', () => {
    // Now = 11:00 Vietnam time (04:00Z), target meal = 17:00 Vietnam time (10:00Z).
    const now = new Date('2026-12-07T04:00:00Z');

    const bangkokPayload: OpenMeteoForecastPayload = {
      timezone: 'Asia/Bangkok',
      utc_offset_seconds: 25200,
      current: { time: '2026-12-07T11:00', temperature_2m: 26, weather_code: 45, precipitation: 0 },
      hourly: {
        time: ['2026-12-07T10:00', '2026-12-07T17:00'],
        temperature_2m: [22, 30],
        weather_code: [63, 0],
        precipitation: [4.2, 0],
        precipitation_probability: [90, 0],
      },
    };
    const fromBangkok = resolveOpenMeteoWeather(bangkokPayload, {
      now,
      targetDate: '2026-12-07',
      targetTime: '17:00',
    });
    expect(fromBangkok.source).toBe('hourly');
    expect(fromBangkok.weather).toBe('mat');
    expect(fromBangkok.label).toBe('Nắng');
    expect(fromBangkok.temperature).toBe(30);
    expect(fromBangkok.observedAt).toBe('17:00');

    // Same real-world weather expressed in GMT (10:00 GMT == 17:00 VN; 17:00 GMT == 00:00 VN next day).
    const gmtPayload: OpenMeteoForecastPayload = {
      timezone: 'GMT',
      utc_offset_seconds: 0,
      current: { time: '2026-12-07T04:00', temperature_2m: 26, weather_code: 45, precipitation: 0 },
      hourly: {
        time: ['2026-12-07T10:00', '2026-12-07T17:00'],
        temperature_2m: [30, 21],
        weather_code: [0, 65],
        precipitation: [0, 8.0],
        precipitation_probability: [0, 95],
      },
    };
    const fromGmt = resolveOpenMeteoWeather(gmtPayload, {
      now,
      targetDate: '2026-12-07',
      targetTime: '17:00',
    });
    expect(fromGmt.source).toBe('hourly');
    expect(fromGmt.weather).toBe('mat');
    expect(fromGmt.label).toBe('Nắng');
    expect(fromGmt.temperature).toBe(30);
    // Must normalize GMT 10:00 to Vietnam 17:00, never 10:00 or 17:00 GMT (rain).
    expect(fromGmt.observedAt).toBe('17:00');
  });

  it('evaluates real Open-Meteo fixtures for Hanoi and TP.HCM Q7 accurately', () => {
    // Hanoi at 14:00 VN looking ahead to 19:00 dinner -> Sunny 26.8°C.
    const hanoiDinner = resolveOpenMeteoWeather(REAL_HANOI_2026_12_07_FIXTURE, {
      now: new Date('2026-12-07T07:00:00Z'),
      targetDate: '2026-12-07',
      targetTime: '19:00',
    });
    expect(hanoiDinner.source).toBe('hourly');
    expect(hanoiDinner.weather).toBe('mat');
    expect(hanoiDinner.label).toBe('Nắng');
    expect(hanoiDinner.temperature).toBe(26.8);
    expect(hanoiDinner.observedAt).toBe('19:00');

    // TP.HCM Q7 on 2026-12-08 at 11:00 VN looking ahead to 14:00 (WMO 95, 1.6mm, 66%) -> Dông.
    const hcmcStorm = resolveOpenMeteoWeather(REAL_HCMC_Q7_FIXTURE, {
      now: new Date('2026-12-08T04:00:00Z'),
      targetDate: '2026-12-08',
      targetTime: '14:00',
    });
    expect(hcmcStorm.source).toBe('hourly');
    expect(hcmcStorm.weather).toBe('mua');
    expect(hcmcStorm.label).toBe('Dông');
    expect(hcmcStorm.temperature).toBe(29.4);
    expect(hcmcStorm.observedAt).toBe('14:00');

    // TP.HCM Q7 on 2026-12-08 at 11:00 VN looking ahead to 17:00 (WMO 3, 0mm, 75%) -> Nhiều mây (not rain).
    const hcmcCloudy = resolveOpenMeteoWeather(REAL_HCMC_Q7_FIXTURE, {
      now: new Date('2026-12-08T04:00:00Z'),
      targetDate: '2026-12-08',
      targetTime: '17:00',
    });
    expect(hcmcCloudy.weather).toBe('mat');
    expect(hcmcCloudy.label).toBe('Nhiều mây');
    expect(hcmcCloudy.observedAt).toBe('17:00');
  });

  it('regression: 07/12 17:00 push never falsely reports "Trời mưa 29.8°C" under sunny Hanoi or dry drizzle, and aligns reason label with WMO data', () => {
    // 1) Hanoi at 17:00 on 2026-12-07 (real fixture: 28.2°C, WMO 1, precip 0).
    const hanoiAt17 = resolveOpenMeteoWeather(REAL_HANOI_2026_12_07_FIXTURE, {
      now: new Date('2026-12-07T10:00:00Z'),
      targetDate: '2026-12-07',
      targetTime: '17:30',
    });
    expect(hanoiAt17.weather).toBe('mat');
    expect(hanoiAt17.label).toBe('Ít mây');
    expect(hanoiAt17.observedAt).toBe('17:00');

    const hanoiCtx = sampleContext({
      weather: hanoiAt17.weather,
      temperatureC: hanoiAt17.temperature,
      weatherLabel: hanoiAt17.label,
      weatherUnavailable: hanoiAt17.fallback,
    });
    const hanoiReasons = reasonsFor(evaluate(hanoiCtx)[0], hanoiCtx);
    expect(hanoiReasons[0]).toBe('Ít mây 28.2°C: hợp với món này.');
    expect(hanoiReasons[0]).not.toContain('mưa');

    // 2) Dry drizzle false positive at 29.8°C (WMO 51 with precipitation = 0).
    const dryDrizzle = resolveOpenMeteoWeather(
      {
        timezone: 'Asia/Bangkok',
        utc_offset_seconds: 25200,
        current: { time: '2026-12-07T17:00', temperature_2m: 29.8, weather_code: 51, precipitation: 0 },
      },
      { now: new Date('2026-12-07T10:00:00Z'), targetDate: '2026-12-07', targetTime: '17:30' },
    );
    expect(dryDrizzle.weather).toBe('mat');
    expect(dryDrizzle.label).toBe('Có mây');
    const dryCtx = sampleContext({
      weather: dryDrizzle.weather,
      temperatureC: dryDrizzle.temperature,
      weatherLabel: dryDrizzle.label,
    });
    expect(reasonsFor(evaluate(dryCtx)[0], dryCtx)[0]).toBe('Có mây 29.8°C: hợp với món này.');

    // 3) Actual drizzle at TP.HCM Q7 (WMO 51, precipitation 0.1 mm): reason must say "Mưa phùn", not generic "Trời mưa".
    const hcmcDrizzle = resolveOpenMeteoWeather(REAL_HCMC_Q7_FIXTURE, {
      now: new Date('2026-12-07T09:00:00Z'), // 16:00 VN looking ahead to 17:30 meal -> 17:00 hourly
      targetDate: '2026-12-07',
      targetTime: '17:30',
    });
    expect(hcmcDrizzle.weather).toBe('mua');
    expect(hcmcDrizzle.label).toBe('Mưa phùn');
    const drizzleCtx = sampleContext({
      weather: hcmcDrizzle.weather,
      temperatureC: hcmcDrizzle.temperature,
      weatherLabel: hcmcDrizzle.label,
    });
    const drizzleEval = evaluate(drizzleCtx)[0];
    expect(reasonsFor(drizzleEval, drizzleCtx)[0]).toBe('Mưa phùn 29.6°C: ưu tiên món nóng, ấm bụng.');
    expect(shortWhy(drizzleEval, drizzleCtx)).toBe('Mưa phùn 29.6°C · món nóng ấm bụng');

    // 4) Unavailable weather omits weather reason and zeroes weather score instead of guessing.
    const unavailableCtx = sampleContext({
      weather: 'mat',
      temperatureC: null,
      weatherLabel: null,
      weatherUnavailable: true,
    });
    const unavailableEval = evaluate(unavailableCtx)[0];
    expect(unavailableEval.wb).toBe(0);
    const unavailableReasons = reasonsFor(unavailableEval, unavailableCtx);
    expect(unavailableReasons).toHaveLength(5);
    expect(unavailableReasons.some(r => /mưa|nắng|dịu|mây|sương|dông/i.test(r))).toBe(false);
    expect(shortWhy(unavailableEval, unavailableCtx)).toBe('Không lặp món trong tuần');
  });
});
