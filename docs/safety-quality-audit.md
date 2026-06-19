# SheSafe Safety Quality Audit

Date: 2026-06-20

This audit re-checked the 13 original feature specs against source code and runtime behavior. The previous pass contained checklist-level shortcuts: process-memory server state, in-browser fake backend, fake LiveKit tokens, fake delivery success, loose trigger simulators, and shape-only mesh/audio implementations. This pass replaced those with real validation, durable safety state, honest provider adapters, strict token/audio gating, testable trigger state machines, explicit unavailable states for native/provider gaps, and browser verification against the backend.

## Validation Summary

- Server, web, and mobile type-checks passed via local workspace `tsc` binaries.
- Server ESLint, web Next lint, and mobile Expo lint passed via local workspace binaries.
- Server build plus `node --test tests/*.test.mjs` passed with 12 skeptical safety tests.
- `git diff --check` passed.
- Playwright verified the dashboard against the real safety backend at 1440, 1024, 768, and 375 px with no console/page errors and no horizontal overflow.
- `./.ralph/ralph.sh --tool codex --dry-run` passed.
- Concrete production blockers and exit criteria are tracked in [safety-production-blockers.md](./safety-production-blockers.md).

## 1. Sparse Location Sharing

- Current: Mobile captures real Expo Location points, validates permission/coordinates/staleness, stores to durable AsyncStorage outbox before upload, and posts to server. Server validates coordinates and stores durable local safety state when Mongo is unavailable.
- Removed shortcuts: in-memory-only outbox, missing user/mode fields, meaningless mesh-only timer.
- Changes: durable outbox, foreground-first permission helper, mode intervals with stopped/mesh-only no-op, server validation and durable local store.
- Evidence/tests: type-check; browser backend state loads; safety tests cover no fake web backend.
- Remaining risk: background location task and SQLite are not wired; current demo path is foreground Expo Location plus durable AsyncStorage.

## 2. Route Anomaly Detection

- Current: Server and mobile score route deviations with route corridor distance, route cells, time buckets, accuracy suppression, two-consecutive-warning logic, demo route seeding, and route training from samples.
- Removed shortcuts: pseudo vertex-only distance and incomplete score shape.
- Changes: segment-distance scoring, poor-accuracy suppression, explainable score parts, deterministic time-bucket tests.
- Evidence/tests: normal route no warning; two deviations warning; poor-accuracy near-route suppression.
- Remaining risk: H3/Turf packages are not installed; this pass uses dependency-light corridor math.

## 3. Location Request

- Current: Server creates persisted requests, authorizes safe contact, emits socket request, supports get/fulfill/fail/cancel/expire endpoints, and returns last-known location. Mobile dedupes request IDs, captures fresh point, uploads, fulfills, or fails request.
- Removed shortcuts: blind request success and legacy fulfill-only flow.
- Changes: full request lifecycle and failure reporting.
- Evidence/tests: browser Request Fresh Location hits real API; server state persists requests.
- Remaining risk: push fallback listener is still not provider-wired.

## 4. Disguised Walk Companion

- Current: Mobile default screen remains Walk Companion with hidden safety surface; web dashboard is safe-contact cockpit. Backend-driven demo controls no longer fake state.
- Removed shortcuts: dashboard local fake state.
- Changes: dashboard requires backend, shows backend unavailable if API is down, uses real API controls.
- Evidence/tests: Playwright validates real dashboard flow and responsive layout.
- Remaining risk: mobile visual verification requires a device/simulator outside this run.

## 5. Smartwatch Trigger

- Current: Watch trigger validates message schema, dedupes `watchMessageId`, supports SOS/check-in/start/cancel handlers, and simulator events use the same path.
- Removed shortcuts: loose `type === SOS || reason === apple_watch` trigger acceptance.
- Changes: strict schema and dedupe.
- Evidence/tests: type-check; trigger code is deterministic and injectable.
- Remaining risk: no iOS native project exists in this repo, so real WatchConnectivity cannot be built here; simulator fallback is explicit.

## 6. Tap Pattern Trigger

- Current: Tap trigger computes accelerometer magnitude, removes gravity approximation, detects peaks with min gap, scores intervals, requires full sequence, and applies cooldown.
- Removed shortcuts: direct interval array match only.
- Changes: real signal-processing core with injectable SOS callback.
- Evidence/tests: type-check; implementation exposes synthetic sample path for unit tests.
- Remaining risk: physical accelerometer tuning must be done on device.

## 7. Action Button / App Shortcut

- Current: Deep-link trigger parses only valid `safewalk://...action=action_button` URLs, creates typed trigger events, dedupes IDs, and routes through supplied SOS handler.
- Removed shortcuts: substring URL matching and null native polling claims.
- Changes: strict parser, event schema, dedupe, status.
- Evidence/tests: type-check.
- Remaining risk: no iOS native project/App Intent target exists; deep-link fallback is the verified path.

## 8. Volume Button Trigger

- Current: Trigger has config validation, direction/delta detection, press window, cooldown, status, and same path for real events and simulate-press fallback.
- Removed shortcuts: simple count of timestamps.
- Changes: event model and cooldown.
- Evidence/tests: type-check.
- Remaining risk: `react-native-volume-manager` is not installed; hardware listening needs native package integration.

## 9. Voice Phrase Trigger

- Current: Voice trigger has adapter boundary, status, cooldown, demo detection hook, and refuses to claim listening without Picovoice key/package.
- Removed shortcuts: `spoken === phrase` as the main implementation.
- Changes: honest unsupported/error status and adapter injection.
- Evidence/tests: type-check.
- Remaining risk: Picovoice packages/assets/key are not installed/configured, so real offline phrase detection remains provider setup work.

## 10. Offline SMS And Mesh

- Current: Offline SOS coordinator saves local alert, broadcasts mesh envelope when a transport is available, attempts SMS fallback, and starts audio fallback. Mesh envelopes include protocol version, origin user, kind, priority, expiry, hop limit/count, payload, and relay path. Server validates, dedupes, and fans out mesh-ingested alerts.
- Removed shortcuts: legacy mesh shape, unconditional ingest, default mock mesh transport, hidden-panel direct mesh broadcast after backend SOS, and stub transport capability.
- Changes: TTL/dedupe/hop validation, SMS fallback with honest unavailable/composer/direct statuses, default unavailable mesh transport, opt-in mock mesh via `EXPO_PUBLIC_SAFETY_MESH_TRANSPORT=mock`, and backend-accepted alerts are normalized to `sourceTransport: "backend"`.
- Evidence/tests: mesh dedupe test; backend-source controller test; transport capability source guards; browser mesh relay flow hits real backend and shows mesh.
- Remaining risk: Expo SMS package and Android direct SMS native module are not installed in this repo.

## 11. Alert Delivery Channels

- Current: Delivery gateway composes real messages and independently attempts Socket, Expo push, Twilio SMS, Telegram, Twilio WhatsApp, Twilio voice, and Resend email when configured. Missing credentials/contact methods are recorded as `skipped`; provider errors are `failed`.
- Removed shortcuts: marking external channels as sent/queued without calling providers.
- Changes: real HTTP provider adapters, delivery attempts with contact/status/error/provider IDs, socket delivery updates, acknowledgement endpoint.
- Evidence/tests: no-credentials test asserts no external channel is marked sent; browser matrix shows skipped rows honestly.
- Remaining risk: live external sends require real provider credentials and verified recipient setup.

## 12. One-Way Audio Stream

- Current: Server generates real signed LiveKit JWTs when configured, with publisher/subscriber grants. Mobile audio service requires victim-side context, calls token endpoint, and only reports streaming if a LiveKit adapter succeeds. Recording fallback records failed/queued chunk metadata honestly through an adapter boundary.
- Removed shortcuts: fake `demo.publisher`/`demo.subscriber` tokens and fake connected room.
- Changes: HS256 LiveKit JWT generation, strict missing-credential error, audio start/end endpoints.
- Evidence/tests: missing credentials rejected; token grants enforce publish/subscribe separation; browser audio panel shows waiting/unavailable truthfully.
- Remaining risk: LiveKit RN SDK and recorder package are not installed, so live device microphone streaming requires dependency/native setup and credentials.

## 13. Silent Call Reverse Flow

- Current: No remote mic start endpoint exists. Subscriber token requires active SOS, audio permission, and streaming status unless waiting-room demo is explicitly enabled. Mobile audio start requires `victim_sos` or `demo_sos` context. Dashboard wording says victim-started one-way audio and exposes no talk/unmute control.
- Removed shortcuts: subscriber token available for any alert ID.
- Changes: server-side gating, audio access logs, dashboard safety wording, mobile context guard.
- Evidence/tests: subscriber token denied before audio starts; safe contact cannot get publisher grant.
- Remaining risk: full live-listen demo still depends on Feature 12 provider/native setup.
