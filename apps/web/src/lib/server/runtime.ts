import { createHandlers } from './handlers';
import { createSuggestionService } from './suggestion';
import { createWeatherService } from './weather';
import { createServiceClient } from './server-client';
import { authenticate, recordHistory, repository } from './supabase';

const weatherService = createWeatherService({ reserve: async units => { const { data, error } = await createServiceClient().rpc('reserve_weather_units', { p_units: units }); if (error) throw new Error('Weather budget unavailable'); return data === true; } });
export const handlers = createHandlers({
  authenticate,
  service: session => createSuggestionService({ repository: repository(session), weather: weatherService }),
  recordHistory,
});
