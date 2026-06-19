# SheSafe Production-Readiness Blockers

Date: 2026-06-20

This file separates implemented code paths from items that cannot be truthfully called production-ready in this repository yet. A blocker is not a vague risk: it has an owner-facing unlock path and objective evidence required before the feature can be marked production-ready.

## Summary

| Feature | Production state | Blocker |
| --- | --- | --- |
| 1. Sparse location sharing | Partially production-ready | Background location and SQLite persistence not wired. |
| 2. Route anomaly detection | Demo-ready, not production ML | H3/Turf/Mapbox route matching not installed or validated. |
| 3. Location request | Mostly production-ready | Push fallback not wired. |
| 4. Disguised Walk Companion | Demo-ready | Mobile visual/device QA not completed in this environment. |
| 5. Smartwatch trigger | Blocked for production | No iOS native project/watchOS target in repo. |
| 6. Tap-pattern trigger | Core ready | Physical accelerometer tuning not completed. |
| 7. Action Button/App Shortcut | Fallback ready, native blocked | No iOS native App Intent target in repo. |
| 8. Volume button trigger | Core ready, native blocked | `react-native-volume-manager` not installed/tested. |
| 9. Voice phrase trigger | Adapter boundary ready, provider blocked | Picovoice packages/assets/access key not installed/configured. |
| 10. Offline SMS and mesh | Protocol/API ready, native blocked | SMS package/native module and real mesh transport not installed. |
| 11. Delivery channels | Provider-adapter ready | Live external sends require credentials and verified recipients. |
| 12. One-way audio stream | Server token/policy ready, native/provider blocked | LiveKit RN SDK, recorder package, LiveKit credentials not configured. |
| 13. Silent-call reverse flow | Policy/gating ready | Full live-listen proof depends on Feature 12 provider/native setup. |

## Blockers And Exit Criteria

### 1. Sparse Location Sharing

Implemented:
- Foreground Expo Location capture.
- Coordinate/staleness validation.
- Durable AsyncStorage outbox before upload.
- Real server validation and durable local safety state.

Blocked:
- SQLite tables from the spec are not implemented.
- Background `TaskManager` location updates are not registered.

Unlock steps:
1. Add `expo-sqlite` and implement `safetyDb.ts`, migrations, and `local_location_points`.
2. Add `backgroundLocationTask.ts` using `expo-task-manager`.
3. Add Expo config permissions for iOS/Android background location.

Required evidence:
- Unit test proving unuploaded SQLite location points survive app restart.
- Device/dev-build test showing foreground beacon upload and queued retry.
- Manual dev-build evidence that background task registers without Expo Go.

### 2. Route Anomaly Detection

Implemented:
- Explainable route-corridor scoring.
- Time buckets.
- Poor GPS suppression.
- Two-consecutive-sample warning.
- Training endpoint from samples.

Blocked:
- H3 package and Turf point-to-line-distance are not installed.
- No Mapbox/Valhalla map-matching validation.

Unlock steps:
1. Install `h3-js` and `@turf/turf` or equivalent package subset.
2. Replace local grid-cell approximation with true H3 cells.
3. Add map-matching or road-corridor integration if judges need road-snapped routes.

Required evidence:
- Tests for H3 neighbor matching and Turf segment distance.
- Route samples over at least two trips produce a saved profile.
- Deviation warning test covers a road-corridor, not only point fixtures.

### 3. Location Request

Implemented:
- Request create/get/fulfill/fail/cancel/expire endpoints.
- Safe-contact authorization.
- Mobile socket request dedupe and fail reporting.
- Dashboard uses real API.

Blocked:
- Expo push fallback is not wired.

Unlock steps:
1. Add `expo-notifications` mobile listener.
2. Store safe-contact/mobile push tokens.
3. Implement server push dispatch for `LOCATION_REQUEST`.

Required evidence:
- Test proving duplicate socket+push request captures location once.
- Manual test with app backgrounded receiving push payload.

### 4. Disguised Walk Companion

Implemented:
- Mobile Walk Companion components and hidden panel exist.
- Web safe-contact cockpit verified against backend.

Blocked:
- No mobile simulator/device screenshot verification was performed in this environment.

Unlock steps:
1. Run Expo dev build on iOS/Android simulator or device.
2. Verify title-tap and long-press PIN entry.
3. Verify hidden panel warning/SOS actions hit backend.

Required evidence:
- Screenshots or video from mobile device/simulator.
- Manual checklist results for correct PIN, wrong PIN, and duress PIN behavior.

### 5. Smartwatch Trigger

Implemented:
- Typed Watch message schema.
- Deduping and same-path simulator handling.

Blocked:
- There is no `ios/` native project or watchOS target in this repo.
- WatchConnectivity receiver cannot be compiled here.

Unlock steps:
1. Run `npx expo prebuild -p ios` or add a maintained native iOS project.
2. Add watchOS SwiftUI target.
3. Add phone WatchConnectivity receiver and React Native bridge.

Required evidence:
- Xcode build succeeds with Watch app target.
- Watch simulator sends SOS and phone receives it.
- Duplicate `watchMessageId` is ignored.

### 6. Tap-Pattern Trigger

Implemented:
- Signal-processing core: magnitude, gravity approximation, peak detection, interval confidence, cooldown.

Blocked:
- No physical-device tuning with Expo Sensors is complete.
- No accelerometer subscription wrapper is wired around the core.

Unlock steps:
1. Add Expo Accelerometer listener wrapper.
2. Persist tap pattern config in SecureStore/SQLite.
3. Tune `minPeakMagnitude` on target devices.

Required evidence:
- Unit tests for synthetic samples.
- Physical device test through pocket/clothing.
- False-positive test while walking/shaking.

### 7. Action Button / App Shortcut

Implemented:
- Strict deep-link parser and duplicate prevention.

Blocked:
- No native App Intents target exists.
- No App Group/UserDefaults bridge exists.

Unlock steps:
1. Add iOS native project.
2. Add `SendSOSIntent`, `SafetyShortcuts`, and native module to read/clear pending trigger.
3. Configure app scheme and entitlements.

Required evidence:
- Xcode build succeeds.
- Apple Shortcuts app shows “Send Safety Alert”.
- Action Button or Shortcut invokes SOS once.

### 8. Volume Button Trigger

Implemented:
- Press-window logic, direction/delta handling, cooldown, and status.

Blocked:
- `react-native-volume-manager` is not installed.
- No native listener/volume reset integration is wired.

Unlock steps:
1. Install `react-native-volume-manager`.
2. Add native listener wrapper and midpoint reset.
3. Add hidden-panel status/error display for unsupported platforms.

Required evidence:
- Physical iOS/Android test with three volume presses.
- Cooldown prevents duplicate SOS.
- Stop restores original volume when possible.

### 9. Voice Phrase Trigger

Implemented:
- Adapter boundary, status model, cooldown, demo detection hook, and honest missing-key/package errors.

Blocked:
- Picovoice packages, model assets, microphone permission flow, and access key are not configured.

Unlock steps:
1. Install `@picovoice/porcupine-react-native` and voice processor package.
2. Add access key and bundled keyword asset.
3. Add microphone permissions to app config.
4. Wire adapter to `VoicePhraseTrigger`.

Required evidence:
- Physical device detects the phrase offline.
- Denied microphone permission fails safely.
- SOS audio releases/owns microphone after voice trigger fires.

### 10. Offline SMS And Mesh

Implemented:
- Offline coordinator saves local alert, creates protocol mesh envelope, attempts SMS, and starts audio fallback.
- Backend validates/dedupes mesh ingest and fans out mesh alerts.
- Direct backend alerts are marked backend-sourced; hidden-panel SOS no longer bypasses backend delivery with a direct mesh send.

Blocked:
- `expo-sms` is not installed.
- Android direct SMS native module is not present.
- Bridgefy/Nearby/Multipeer are not real transports in this repo.
- Mock mesh is now opt-in via `EXPO_PUBLIC_SAFETY_MESH_TRANSPORT=mock`; native mesh transports report unavailable until installed.

Unlock steps:
1. Install `expo-sms`.
2. Add Android direct SMS module if Android silent SMS demo is required.
3. Add at least one native mesh transport or keep mock-only clearly labeled for hackathon.
4. Set `EXPO_PUBLIC_SAFETY_MESH_TRANSPORT=mock` only for staged demo relay.

Required evidence:
- Offline SOS still records local alert if mesh is unavailable.
- iOS composer opens or Android direct SMS sends.
- Two-device relay posts `/safety/mesh/ingest`.

### 11. Alert Delivery Channels

Implemented:
- Provider adapters for Socket, Expo push, Twilio SMS, Telegram, Twilio WhatsApp, Twilio voice, and Resend email.
- Missing credentials are `skipped`; provider errors are `failed`.

Blocked:
- Real provider sends require credentials, verified recipients, sandbox/template setup, and network access.

Unlock steps:
1. Configure Twilio SMS/Voice env vars and verified phone.
2. Configure Telegram bot token and chat ID.
3. Configure WhatsApp sandbox/template or disable channel.
4. Configure Resend sender/domain or disable email.

Required evidence:
- Manual warning sends at least one external warning channel.
- Manual SOS sends SMS, Telegram, and voice call or records provider failure with reason.
- Delivery matrix shows each provider status from backend.

### 12. One-Way Audio Stream

Implemented:
- Signed LiveKit JWT generation when credentials exist.
- Publisher/subscriber grants.
- Mobile context guard and fallback metadata.
- Audio start/end endpoints.

Blocked:
- LiveKit RN SDK is not installed.
- LiveKit server credentials are not configured.
- Audio recorder package/adapter is not installed.

Unlock steps:
1. Install `@livekit/react-native` and required native WebRTC setup.
2. Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `EXPO_PUBLIC_LIVEKIT_URL`.
3. Install/wire recording adapter (`expo-audio` or current supported Expo recording API).

Required evidence:
- Mobile publishes microphone-only track after SOS.
- Dashboard subscriber hears audio.
- Subscriber token cannot publish.
- LiveKit failure stores queued/failed evidence chunk with reason.

### 13. Silent Call Reverse Flow

Implemented:
- No remote start endpoint exists.
- Dashboard listen state only requests subscriber token.
- Subscriber token is gated by SOS/audio/permission.
- Mobile audio start requires victim-side context.

Blocked:
- Full live-listen proof depends on Feature 12 LiveKit/mobile audio setup.

Unlock steps:
1. Complete Feature 12 live audio setup.
2. Verify dashboard before SOS cannot obtain a subscriber token.
3. Verify resolving SOS disconnects/stops audio.

Required evidence:
- Integration test or manual trace: before SOS token denied, after SOS+audio token allowed.
- Dashboard has no talk/unmute/start-microphone control.
