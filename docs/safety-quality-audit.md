# SheSafe Web Safety Quality Audit

Date: 2026-06-20

Scope: this pass audits the web safe-contact cockpit and the backend contracts it uses. Native mobile/watch/provider gaps are called out where the web app can only observe or request real behavior rather than produce it.

## Validation Summary

- `npx --yes yarn@1.22.22 type-check` passed across mobile, server, and web.
- `npx --yes yarn@1.22.22 lint` passed across mobile, server, and web.
- `npx --yes yarn@1.22.22 test` passed, including workspace builds, Next production build, server build, and 16 skeptical safety tests.
- Playwright loaded `http://127.0.0.1:3001` at 1440x1000 and 390x900 with no console errors, no page errors, no horizontal overflow, no fake demo controls, and an enabled real fresh-location request action.
- Playwright clicked `Request Fresh Location`; the backend created a persisted `pending` socket request and the web UI displayed the created request.
- Runtime CORS validation confirmed `Access-Control-Allow-Origin: http://127.0.0.1:3001` for the local dashboard origin.

## 1. Sparse Location Sharing

- Current: the web dashboard fetches `/safety/state`, listens to safety socket events, and displays latest backend location, timestamp, accuracy, source, and mode.
- Shortcut found: the previous dashboard generated `normalPoint()` fallback coordinates for the demo user.
- Defects/risks found: a safe contact could see fabricated coordinates even when the backend had no location.
- Changes made: removed all browser-created location points; empty state now stays empty until the backend receives real mobile/server data.
- Evidence: runtime `/safety/state` returned `latest: false`; Playwright showed the empty location state without fake coordinates.
- Tests: source guard rejects `normalPoint`, `deviationPoint`, demo IDs, and browser demo sources.
- Validation: root test, web build, lint, type-check, and Playwright smoke passed.
- Remaining risk: real sparse updates still depend on the mobile app sending foreground/background location points.

## 2. Route Anomaly Detection

- Current: web renders trained backend route lines, anchors, location accuracy, and anomaly markers on real OpenStreetMap/Leaflet tiles.
- Shortcut found: the web used a CSS-only fake route drawing, and the server silently fell back to `demoRouteProfile` when no route existed.
- Defects/risks found: clean installs appeared to have a learned route and could score anomalies against demo data.
- Changes made: added `SafetyMap`; removed CSS fake map; `/safety/state` no longer auto-seeds demo route data; anomaly scoring returns no warning when no profile is trained.
- Evidence: `/safety/state` returned `routeProfile: null`; Playwright showed the honest no-route/no-location state.
- Tests: added no-profile anomaly test and no-auto-seed state endpoint test.
- Validation: all tests and web build passed.
- Remaining risk: route training still needs enough real samples from mobile or an explicit training call.

## 3. Location Request

- Current: web uses the real `/safety/location/request` endpoint with visible/editable monitored-user and safe-contact IDs populated from backend safe contacts.
- Shortcut found: the previous API helper hardcoded `demo-user-ana` and `contact-mila`.
- Defects/risks found: the request path could only work for hidden demo identities and CORS blocked the real browser request from `127.0.0.1:3001`.
- Changes made: removed hardcoded IDs from web API helpers; fixed server CORS origin validation and local dev allowlist.
- Evidence: Playwright clicked the button and backend state showed `locreq-*` with `status: pending` and `transport: socket`.
- Tests: source guards verify no web hardcoded demo IDs; full browser smoke verifies the action is enabled and creates backend state.
- Validation: CORS header check returned HTTP 200 with the correct origin.
- Remaining risk: fulfillment requires a connected mobile client to receive the socket request and upload a fresh point.

## 4. Disguised Walk Companion

- Current: web is strictly the safe-contact cockpit; it observes backend alerts and contact permissions.
- Shortcut found: the web included “Demo Controls” that simulated commute, deviation, SOS, and mesh.
- Defects/risks found: the web could bypass mobile hidden/disguised UX entirely by manufacturing outcomes.
- Changes made: removed all simulation controls and all browser-side alert/location/mesh generation.
- Evidence: Playwright confirmed no demo/simulate/SOS controls render.
- Tests: source guard rejects `Demo Controls`, `simulateSOS`, and `simulateMesh`.
- Validation: lint/type/build/test/browser smoke passed.
- Remaining risk: the disguised mobile UI must still be verified on device/simulator.

## 5. Smartwatch Trigger

- Current: web labels and displays backend alerts whose reason is `apple_watch` or `watch_simulator`; it does not simulate them.
- Shortcut found: the previous dashboard had a button to create an Apple Watch SOS alert in the browser.
- Defects/risks found: the web could claim smartwatch trigger completion without a watch/mobile/backend event path.
- Changes made: removed browser alert creation and retained reason-label rendering for real backend alerts.
- Evidence: source search found no web `createAlert` helper or watch simulation controls.
- Tests: web fake-control source guard.
- Validation: full test suite passed.
- Remaining risk: actual WatchConnectivity/native watch trigger remains outside web scope.

## 6. Tap-Pattern Trigger

- Current: web displays real backend `tap_pattern` SOS alerts in the timeline and delivery matrix.
- Shortcut found: the previous dashboard created tap-pattern SOS alerts locally.
- Defects/risks found: trigger detection could be bypassed from the dashboard.
- Changes made: removed local SOS creation; timeline now only renders alerts returned by `/safety/state`.
- Evidence: no `demoAlert` or `SOS: tap_pattern` remains in web source or rendered UI.
- Tests: web dashboard source guard.
- Validation: Playwright smoke confirmed no fake trigger controls.
- Remaining risk: physical accelerometer tuning is mobile-side.

## 7. Action Button / App Shortcut

- Current: web maps `action_button` and `app_shortcut` reasons from backend alerts to readable timeline labels.
- Shortcut found: the previous dashboard had a browser SOS button for this trigger.
- Defects/risks found: shortcut/deep-link behavior could be marked complete without the app shortcut path firing.
- Changes made: removed browser-triggered SOS creation; retained real alert display.
- Evidence: web source contains no `createAlert` helper and no action-button simulation.
- Tests: source guard.
- Validation: full repo test passed.
- Remaining risk: iOS Action Button/App Shortcut invocation must be verified on device.

## 8. Volume Button Trigger

- Current: web renders `volume_pattern` backend alerts with status, source transport, audio status, and delivery attempts.
- Shortcut found: the previous dashboard had a browser button for volume SOS.
- Defects/risks found: hardware trigger behavior could be faked from the web UI.
- Changes made: removed local SOS creation; web is now observer-only for this trigger.
- Evidence: no `SOS: volume_pattern` rendered in Playwright smoke.
- Tests: web fake-control source guard.
- Validation: all checks passed.
- Remaining risk: native volume-button listener package/device validation is mobile-side.

## 9. Voice Phrase Trigger

- Current: web renders `voice_phrase` backend alerts when received.
- Shortcut found: the previous dashboard generated voice SOS alerts locally.
- Defects/risks found: offline phrase recognition could be bypassed from the web app.
- Changes made: removed browser alert generation; retained honest timeline/delivery display.
- Evidence: no voice simulation controls render.
- Tests: source guard.
- Validation: full test suite passed.
- Remaining risk: phrase detector dependency/key/device validation is mobile-side.

## 10. Offline SMS And Mesh

- Current: web displays backend `meshEnvelopes` and alerts whose `sourceTransport` is `mesh`.
- Shortcut found: the previous dashboard fabricated a mesh envelope with `dashboard-demo-relay`.
- Defects/risks found: the web could claim offline relay delivery without mobile mesh transport or backend ingest.
- Changes made: removed web `ingestMesh` helper and mesh simulation; mesh UI reads backend state only.
- Evidence: source guard rejects `dashboard-demo-relay` and `ingestMesh`; runtime state showed zero mesh envelopes instead of fake success.
- Tests: mesh dedupe test and web fake-source guards.
- Validation: full test suite and browser smoke passed.
- Remaining risk: real offline mesh delivery still needs a mobile mesh transport and devices.

## 11. Alert Delivery Channels

- Current: delivery matrix renders actual backend delivery attempts, provider status/message IDs, errors, and unattempted rows.
- Shortcut found: previous browser-created alerts included client-made pending delivery attempts.
- Defects/risks found: matrix could show fake pending fanout unrelated to the delivery gateway.
- Changes made: removed client delivery-attempt creation; matrix derives from alert `deliveryAttempts` only.
- Evidence: no active alert shows no fanout; delivery test confirms absent credentials never mark external channels as sent.
- Tests: delivery gateway no-fake-success test and dashboard source guard.
- Validation: root test passed.
- Remaining risk: live external sends require Twilio, Telegram, WhatsApp, Resend, and push credentials/recipient setup.

## 12. One-Way Audio Stream

- Current: web adds `livekit-client`, requests a real subscriber token from `/safety/livekit/alert/:alertId/subscriber-token`, connects to LiveKit only when the backend returns token and URL, and disables listen until victim audio status is `streaming`.
- Shortcut found: previous web audio panel only changed text and never requested a token or connected.
- Defects/risks found: safe contacts could not actually listen even when backend audio was active.
- Changes made: implemented real subscriber token request, LiveKit room connection, remote audio track attachment, disconnect, and error display.
- Evidence: source guard confirms `requestSubscriberToken` and `livekit-client` are used.
- Tests: LiveKit missing-credentials rejection and one-way grant tests; web audio source guard.
- Validation: type-check/build passed with the new dependency.
- Remaining risk: live audio requires `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and a victim publisher stream.

## 13. Silent Call Reverse Flow

- Current: web cannot start victim audio, cannot request publisher tokens, and cannot speak back; it only requests a subscriber token when SOS audio is already streaming.
- Shortcut found: earlier audit claims were not backed by a real web token/listen path.
- Defects/risks found: wording alone was insufficient proof that reverse activation was impossible.
- Changes made: audio component has no `audio-started` or publisher-token path; listen button gates on `sos_active`, `streaming`, safe-contact permission, alert ID, and contact ID.
- Evidence: source guard verifies no victim audio start or publisher token strings exist in the web audio component.
- Tests: subscriber is denied before audio starts; subscriber grant has `canPublish: false`.
- Validation: full test suite passed.
- Remaining risk: production should add audit-log display for listen attempts if safe contacts need visible access history.
