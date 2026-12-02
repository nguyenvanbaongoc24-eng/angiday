/* global Response */
const originalFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  if (String(input).startsWith('https://api.open-meteo.com/v1/forecast')) {
    return Promise.resolve(new Response(JSON.stringify({ current: { temperature_2m: 33, weather_code: 0 } }), { status: 200, headers: { 'content-type': 'application/json' } }));
  }
  return originalFetch(input, init);
};
