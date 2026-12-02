# Recommendation engine

Import from `@angiday/engine`. Supply all inputs through `Context`; initialize `settings.minReviews` with `DEFAULT_MIN_REVIEWS` (50), or provide another threshold. Missing review counts do not qualify. History entries use whole days ago, as in the prototype. `shuffle` returns the resulting seed for the next request; after 12 unchanged draws it samples from the other eligible dishes using that seed.

`getLunarDay`, `isMung1`, and `isRam` accept a `Date` instant and interpret its calendar day in UTC+07. The pinned offline lunar library's conversion function is called with an explicit UTC+07 timezone. The engine does not obtain the current time itself.
