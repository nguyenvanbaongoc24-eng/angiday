import { createHandlers } from './handlers';
import { createSuggestionService } from './suggestion';
import { weatherService } from './weather';
import { authenticate, recordHistory, repository } from './supabase';

export const handlers = createHandlers({
  authenticate,
  service: session => createSuggestionService({ repository: repository(session), weather: weatherService }),
  recordHistory,
});
