# BLMusicx personal iOS edition

Based on the MIT-licensed BiliMusic 0.6.4 source at `cdeb3372846d40f776e4d6072f35d097fb1569d5`. Retain the upstream copyright and license notices.

- Three top-level views: player (launch view), record shelf (search and saved records), and settings. The queue is a player overlay, not another top-level destination.
- Original dark vinyl UI; a record's cover is shown on the shelf without a protruding disc. One heart saves or removes the whole record. Multi-part source records remain grouped, with the chosen track delegated to the existing playback queue.
- The title cleanup is display-only; original source identifiers and metadata are preserved.
- Original native player, account, access checks, collection store and lyrics remain responsible for their existing behavior. No additional media provider or remote service is introduced; existing content access restrictions remain in place.
- Upstream update polling and unrelated plugins/social/statistics entry points are not installed in the personalized iOS shell. The original desktop shell is preserved.
- Separate iOS bundle identifier and original record artwork app icon. Unsigned IPA is produced by the upstream iOS build pipeline with a separate package name.

## Focused verification

After installing the pinned dependencies, build the existing plugin SDK and UI package with `pnpm run build:plugin-sdk` and `pnpm run build:plugin-ui`, then run `pnpm run typecheck`, `pnpm run test:vitest tests/vinyl-title.test.ts tests/vinyl-app.test.tsx`, and `pnpm run build`. The tests mock provider and playback data; they check presentation, collection and selection behavior without retrieving music. Native packaging, actual iPhone layout and playback are separate acceptance steps.

### Power-conscious presentation
The record animation and arm transition stop while another page covers the player or the document is hidden. The progress/arm/lyric views subscribe only while visible. The arm updates on whole-second ticks and lyrics update only when their active line changes; playback progress no longer rerenders the record artwork, album metadata or favorite control. On return they read current playback state directly. Native AVPlayer, network buffering, sleep timer and session recovery are unchanged. The offline UI test verifies covered/background suspension, immediate recovery and no extra artwork renders. Actual device thermal and battery savings require a real-device comparison.

### Second draft (device feedback)
The shelf uses complete wrapped titles on two-column typographic cards without fetching remote cover art. The player record has a fixed decorative label; song identity, account collections and playback remain unchanged. Queue playlist actions are hidden only within the personalized player. For long compilations with official or saved timestamp chapters, the current chapter uses the existing strict title/artist/duration matcher, stores a validated timed result in the existing chapter song library and offsets its lyrics to the original video clock. No guessed timing, bulk lookup, or new audio processing is performed. If a compilation lacks chapter timestamps or matching timed lyrics, synchronization cannot be guaranteed. The app icon uses an ivory record sleeve palette with charcoal vinyl and restrained red label.
