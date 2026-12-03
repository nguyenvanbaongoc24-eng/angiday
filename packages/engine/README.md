# Recommendation engine

Import from `@angiday/engine`. Supply all inputs through `Context`; initialize `settings.minReviews` with `DEFAULT_MIN_REVIEWS` (50), or provide another threshold. Missing review counts do not qualify. History entries use whole days ago, as in the prototype. `shuffle` returns the resulting seed for the next request; after 12 unchanged draws it samples from the other eligible dishes using that seed.

`suggestionSeed(userId, localDate, meal)` exposes the existing suggestion API's deterministic hash so that the scheduler and API use the same seed. This is an additive export; it does not change selection rules.

`Restaurant.distanceM` accepts `null` when distance is unknown. This is a breaking type change: consumers of the earlier numeric-only contract must handle null.

`getLunarDay`, `isMung1`, and `isRam` accept a `Date` instant and interpret its calendar day in UTC+07. The pinned offline lunar library's conversion function is called with an explicit UTC+07 timezone. The engine does not obtain the current time itself.

Callers using real weather should set `Context.temperatureC` to the measured temperature. Set it to `null` when weather data is unavailable to omit temperature from explanations. Omitting the property preserves the prototype's demonstration temperatures for existing consumers.
