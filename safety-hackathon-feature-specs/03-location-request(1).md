# Feature 3: Location Request At Any Time

# Executive Summary

This file expands the location-request plan into an implementation-ready blueprint.

The original intent is preserved: a safe contact should be able to request the device location at any time. The implementation must return the latest known location immediately and attempt to obtain a fresh location from the victim device when possible. The existing plan already identifies Locatr's Socket.io backend/dashboard as the primary path and Expo Notifications as push fallback. This expanded plan defines the exact request lifecycle, database model, socket/push messages, mobile service behavior, dashboard behavior, expiry handling, permission handling, offline fallback, tests, and acceptance criteria.

Primary implementation goal:

```text
Safe contact clicks Request Location
  -> backend creates LocationRequest
  -> backend emits socket request and optional push/data notification to victim device
  -> victim mobile app captures one fresh location point
  -> victim mobile app uploads point and fulfills request
  -> dashboard updates from pending to fulfilled
```

Important hackathon assumption: the live demo should rely on Socket.io with both apps foregrounded, because push setup can be time-consuming. Push support should be implemented or stubbed as fallback, but the demo must not depend on push delivery.

# Global Dependencies

## Required feature dependencies

- Feature 1 sparse location sharing:
  - `LocationBeaconService.getFreshPoint("fresh_request")`.
  - `POST /safety/location`.
  - latest location API.
  - SQLite outbox.
- Safe contact model or demo-safe-contact stub.
- Socket.io server and client wiring.
- Web dashboard with safe-contact controls.
- Mobile user identity and target user ID.

## Mobile packages

```bash
yarn add expo-notifications
```

Already expected from Feature 1:

```bash
yarn add expo-location expo-sqlite
```

## Server packages

```bash
yarn add zod nanoid
```

Use existing Socket.io dependency.

## Documentation references

- Expo Notifications: https://docs.expo.dev/versions/latest/sdk/notifications/
- Expo push setup: https://docs.expo.dev/push-notifications/push-notifications-setup/
- Expo Location: https://docs.expo.dev/versions/latest/sdk/location/

## Environment variables

Server:

```env
SAFETY_LOCATION_REQUEST_TTL_SECONDS=60
SAFETY_DEMO_USER_ID=demo-user-ana
SAFETY_ENABLE_PUSH_LOCATION_REQUEST=false
```

Mobile:

```env
EXPO_PUBLIC_ENABLE_PUSH_LOCATION_REQUEST=false
```

## Assumptions

1. "At any time" means:
   - always return server last-known location if one exists,
   - best-effort fresh location request if device is reachable.
2. A safe contact has already been approved or exists as a hackathon demo contact.
3. Requesting location should not create SOS.
4. If victim phone is offline, safe contact sees last-known location and request expiry state.

### Expanded Implementation Plan

## 1. Define request types

Create or update:

```text
apps/mobile/src/safety/location/locationRequest.types.ts
apps/server/src/modules/safety/locationRequest.types.ts
```

Types:

```ts
export type LocationRequestStatus =
  | "pending"
  | "fulfilled"
  | "expired"
  | "failed"
  | "cancelled";

export type LocationRequestTransport =
  | "socket"
  | "push"
  | "socket_and_push"
  | "manual_demo";

export type LocationRequest = {
  id: string;
  requesterContactId: string;
  requesterUserId?: string;
  targetUserId: string;
  status: LocationRequestStatus;
  transport: LocationRequestTransport;
  latestLocationPointIdAtRequest?: string | null;
  fulfilledLocationPointId?: string | null;
  failureReason?: string | null;
  createdAt: string;
  expiresAt: string;
  fulfilledAt?: string | null;
  expiredAt?: string | null;
};

export type LocationRequestCreateRequest = {
  targetUserId: string;
  requesterContactId: string;
};

export type LocationRequestCreateResponse = {
  ok: true;
  request: LocationRequest;
  lastKnownLocation?: LocationPoint | null;
};

export type LocationRequestFulfillRequest = {
  requestId: string;
  locationPointId: string;
};

export type LocationRequestPushPayload = {
  type: "LOCATION_REQUEST";
  requestId: string;
  requesterContactId: string;
  expiresAt: string;
};
```

Required rule:

- The request ID is server-generated.
- The mobile app must never trust only a push payload; it should call the server to verify that the request is still pending if feasible.

## 2. Add server data model

Create:

```text
apps/server/src/modules/safety/models/LocationRequest.model.ts
```

Schema:

```ts
const LocationRequestSchema = new Schema(
  {
    requesterContactId: { type: String, required: true, index: true },
    requesterUserId: { type: String },
    targetUserId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["pending", "fulfilled", "expired", "failed", "cancelled"],
      default: "pending",
      index: true,
    },
    transport: {
      type: String,
      enum: ["socket", "push", "socket_and_push", "manual_demo"],
      default: "socket",
    },
    latestLocationPointIdAtRequest: String,
    fulfilledLocationPointId: String,
    failureReason: String,
    expiresAt: { type: Date, required: true, index: true },
    fulfilledAt: Date,
    expiredAt: Date,
  },
  { timestamps: true }
);

LocationRequestSchema.index({ targetUserId: 1, createdAt: -1 });
LocationRequestSchema.index({ status: 1, expiresAt: 1 });
```

## 3. Implement server controller

Create or update:

```text
apps/server/src/modules/safety/controllers/locationRequest.controller.ts
apps/server/src/modules/safety/services/LocationRequestService.ts
apps/server/src/modules/safety/safety.routes.ts
```

Endpoints:

```text
POST /safety/location/request
GET  /safety/location/request/:requestId
POST /safety/location/request/:requestId/fulfill
POST /safety/location/request/:requestId/fail
POST /safety/location/request/:requestId/cancel
```

`POST /safety/location/request` steps:

1. Authenticate requester or use demo requester.
2. Parse `targetUserId` and `requesterContactId`.
3. Verify requester is a safe contact for target user.
4. Verify safe contact permission `canRequestLocation` is true.
5. Rate-limit requester:
   - max 3 fresh requests per 5 minutes per target user in non-demo mode.
   - in demo mode allow bypass with env flag.
6. Fetch latest known location for target user.
7. Create `LocationRequest`:
   - `status: "pending"`.
   - `expiresAt = now + ttl`.
   - `latestLocationPointIdAtRequest = latest point id if exists`.
8. Emit socket event to target user's mobile socket room:

```ts
io.to(`user:${targetUserId}:mobile`).emit("location:request", {
  requestId,
  requesterContactId,
  expiresAt,
});
```

9. Optionally send push notification/data payload if enabled and push token exists.
10. Emit dashboard event:

```ts
io.to(`user:${targetUserId}:dashboard`).emit("location-request:created", request);
```

11. Return the request and latest known location immediately.

`POST /fulfill` steps:

1. Authenticate target user mobile device.
2. Load request.
3. If request not found, return `404`.
4. If request expired, mark expired and return `409`.
5. If request already fulfilled, return existing fulfilled request.
6. Verify `targetUserId` matches authenticated user.
7. Verify `locationPointId` belongs to target user.
8. Set:
   - `status: "fulfilled"`.
   - `fulfilledLocationPointId`.
   - `fulfilledAt`.
9. Emit dashboard event `location-request:fulfilled`.
10. Return fulfilled request.

`POST /fail` steps:

1. Authenticate target user mobile device.
2. Load request.
3. If still pending, set `status: "failed"` and `failureReason`.
4. Emit dashboard event.
5. Return request.

## 4. Implement request expiry job

Create:

```text
apps/server/src/modules/safety/jobs/expireLocationRequests.job.ts
```

Hackathon-simple implementation:

1. Run interval every 15 seconds while server process is active.
2. Query pending requests where `expiresAt < now`.
3. Mark them `expired` with `expiredAt = now`.
4. Emit `location-request:expired` to dashboard room.
5. Log count expired.
6. Keep the job idempotent.

Production-later note:

- Replace interval with queue/cron if needed.

## 5. Implement mobile `LocationRequestService`

Create:

```text
apps/mobile/src/safety/location/LocationRequestService.ts
```

Interface:

```ts
export class LocationRequestService {
  async start(): Promise<void>;
  async stop(): Promise<void>;
  subscribeToSocketRequests(): void;
  subscribeToPushRequests(): void;
  async handleRequest(requestId: string, source: "socket" | "push" | "manual_demo"): Promise<void>;
}
```

`start()` steps:

1. Initialize socket listener.
2. Register push notification listener if enabled.
3. Register app foreground listener if needed.
4. Load any pending requests from local queue if app crashed earlier.
5. Emit service status to hidden debug panel.

`handleRequest()` steps:

1. Check if request is already being handled locally.
2. Store request ID in an in-memory `activeRequestIds` set.
3. Optionally call `GET /safety/location/request/:requestId` to verify request exists and is pending.
4. If request is expired or cancelled, stop.
5. Call `LocationBeaconService.getFreshPoint("fresh_request")`.
6. Upload point through Feature 1 `POST /safety/location`.
7. Call `POST /safety/location/request/:requestId/fulfill` with uploaded point ID.
8. If location permission is denied:
   - call fail endpoint with `LOCATION_PERMISSION_DENIED`.
   - do not crash.
9. If GPS times out:
   - call fail endpoint with `LOCATION_TIMEOUT`.
   - dashboard should still show last-known location.
10. If backend is offline:
   - queue a local fulfillment attempt in outbox.
   - dashboard will eventually mark expired unless mesh or reconnect succeeds.
11. Remove request ID from `activeRequestIds`.

Push listener steps:

1. Receive notification.
2. Verify payload type equals `LOCATION_REQUEST`.
3. Extract request ID.
4. Ignore payload if `expiresAt` is in the past.
5. Call `handleRequest(requestId, "push")`.

Socket listener steps:

1. Listen for `location:request`.
2. Validate event payload.
3. Call `handleRequest(requestId, "socket")`.

## 6. Implement mobile local request queue

Add SQLite table:

```sql
CREATE TABLE IF NOT EXISTS local_location_requests (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

Use cases:

1. Record incoming request for debug/audit.
2. Avoid handling same request repeatedly.
3. Retry fulfillment if point upload succeeds but fulfill call fails.

Methods:

```ts
insertOrUpdateLocalLocationRequest(...)
markLocalLocationRequestHandled(...)
getPendingLocalLocationRequests(...)
```

## 7. Implement web dashboard UI

Create or update:

```text
apps/web/src/features/safety/components/LocationRequestButton.tsx
apps/web/src/features/safety/components/LocationRequestStatus.tsx
apps/web/src/features/safety/hooks/useLocationRequest.ts
```

Button behavior:

1. Button label default: `Request Fresh Location`.
2. On click:
   - disable button.
   - call `POST /safety/location/request`.
   - immediately show latest known location from response if available.
   - show status `Fresh location requested...`.
3. Subscribe to request events:
   - `location-request:created`.
   - `location-request:fulfilled`.
   - `location-request:expired`.
   - `location-request:failed`.
4. If fulfilled:
   - update map to fulfilled location.
   - show "Fresh location received at <time>".
5. If expired:
   - show "Fresh location unavailable; showing last known from <time>".
6. If failed:
   - show failure reason.
7. Re-enable button after success/failure/expiry.

Display data:

```text
Last known location: <timestamp>
Fresh request status: pending / fulfilled / expired / failed
Requested by: <safe contact name>
Time remaining: <countdown>
```

## 8. Add audit trail

Server:

1. Record every location request in `LocationRequest`.
2. Record requester ID/contact ID.
3. Record status transitions.
4. Expose request list in hidden/demo panel if needed.

Mobile:

1. Store local request history.
2. Show last five incoming requests in hidden panel:
   - request ID,
   - source socket/push,
   - status,
   - timestamp,
   - failure reason.

## 9. Demo shortcut path

Implement a manual demo trigger:

```text
POST /safety/location/request
transport = "manual_demo"
```

Or mobile demo panel:

```text
Simulate Incoming Location Request
```

Behavior:

1. Calls `LocationRequestService.handleRequest("demo-request-id", "manual_demo")`.
2. If no backend request exists, create a local-only request and capture a fresh point.
3. Use only for stage backup if socket/push fails.

### Dependencies and Interactions

## Files created or changed

Mobile:

```text
apps/mobile/src/safety/location/locationRequest.types.ts
apps/mobile/src/safety/location/LocationRequestService.ts
apps/mobile/src/safety/location/LocationBeaconService.ts
apps/mobile/src/safety/db/migrations.ts
apps/mobile/src/safety/db/eventOutbox.ts
apps/mobile/src/safety/ui/HiddenSafetyPanel.tsx
```

Server:

```text
apps/server/src/modules/safety/models/LocationRequest.model.ts
apps/server/src/modules/safety/controllers/locationRequest.controller.ts
apps/server/src/modules/safety/services/LocationRequestService.ts
apps/server/src/modules/safety/jobs/expireLocationRequests.job.ts
apps/server/src/modules/safety/services/LocationService.ts
apps/server/src/modules/safety/safety.routes.ts
```

Web:

```text
apps/web/src/features/safety/components/LocationRequestButton.tsx
apps/web/src/features/safety/components/LocationRequestStatus.tsx
apps/web/src/features/safety/components/LiveMap.tsx
apps/web/src/features/safety/hooks/useLocationRequest.ts
apps/web/src/features/safety/hooks/useSafetySocket.ts
```

## Feature interactions

- Uses Feature 1 `getFreshPoint` and location upload.
- Uses safe contacts/permissions from delivery or contact module.
- Uses Feature 11 push/socket delivery patterns.
- Does not trigger Feature 12 audio.
- Does not trigger Feature 2 anomaly unless configured to evaluate fresh request points.
- Offline behavior can use Feature 10 outbox/mesh later.

### Edge Cases and Risks

## Reachability risks

1. Victim phone may be offline.
2. Victim app may be killed.
3. Socket may be disconnected.
4. Push notification may not arrive.
5. Mobile may receive request after expiry.
6. Mobile may capture point but fail to upload it.

## Permission/location risks

1. Foreground location permission denied.
2. Background location permission absent.
3. GPS timeout.
4. Location accuracy poor.
5. Simulator returns no SMS/GPS/push functionality.

## State risks

1. Same request delivered through both socket and push.
2. Safe contact double-clicks request button.
3. Fulfill arrives after request expired.
4. Request is cancelled while mobile is capturing location.
5. Server restarts before expiry job fires.
6. Dashboard refresh loses pending request unless fetched.

## Privacy and abuse risks

1. Safe contacts should not request location unless authorized.
2. Every request should be visible in audit trail.
3. Rate limiting should exist outside demo mode.
4. Do not silently escalate a location request into SOS.

# Implementation Order

1. Implement `LocationRequest` types.
2. Add server `LocationRequest` model.
3. Add `POST /safety/location/request`.
4. Add socket event emission.
5. Add web dashboard request button.
6. Add mobile socket listener.
7. Call `LocationBeaconService.getFreshPoint("fresh_request")`.
8. Fulfill request after point upload.
9. Add expiry job.
10. Add push notification fallback.
11. Add local request queue/audit trail.
12. Add demo manual fallback.
13. Add tests.

# add tests

## Unit tests: server request lifecycle

1. Create valid request:
   - Input: target user and approved safe contact.
   - Expected: status `pending`, expiry set, latest location included if exists.

2. Unauthorized safe contact:
   - Input: requester not linked to user.
   - Expected: `403`.

3. Contact without permission:
   - Input: contact exists but `canRequestLocation = false`.
   - Expected: `403`.

4. Rate limit:
   - Input: 4 requests within 5 minutes.
   - Expected: 4th returns `429` outside demo mode.

5. Fulfill pending request:
   - Input: valid request ID and location point ID.
   - Expected: status `fulfilled`.

6. Fulfill expired request:
   - Input: request with past `expiresAt`.
   - Expected: `409` and status `expired`.

7. Duplicate fulfill:
   - Input: fulfill same request twice.
   - Expected: idempotent success with existing fulfilled state.

8. Fail request:
   - Input: pending request and failure reason.
   - Expected: status `failed`.

## Unit tests: mobile service

Use mocked socket, push, LocationBeaconService, and API client.

1. Socket request triggers location capture.
2. Push request triggers location capture.
3. Duplicate socket+push request handled only once.
4. Expired request ignored.
5. Permission denied calls fail endpoint.
6. GPS timeout calls fail endpoint.
7. Upload failure queues local fulfillment.
8. Successful point upload calls fulfill endpoint.
9. `stop()` removes socket/push listeners.

## Integration tests

1. Dashboard creates request:
   - Expected server creates DB row.
2. Server emits socket event:
   - Mock mobile socket receives `location:request`.
3. Mobile fulfills:
   - Mock mobile posts fresh location and fulfill call.
4. Dashboard receives fulfilled event:
   - Expected UI updates to fulfilled.
5. Expiry job:
   - Create request with past expiry.
   - Run job.
   - Expected status `expired` and dashboard event emitted.

## End-to-end/manual tests

1. Open victim mobile app and safe-contact dashboard.
2. Start sparse location mode.
3. Click `Request Fresh Location`.
4. Confirm victim receives request.
5. Confirm dashboard updates from pending to fulfilled.
6. Enable simulated offline on victim.
7. Click request again.
8. Confirm dashboard shows last-known and request eventually expires.
9. Disable offline.
10. Confirm queued point behavior is visible if implemented.

# add acceptance criteria

## Feature-level acceptance criteria

1. Server exposes `POST /safety/location/request`.
2. Server exposes fulfill/fail/status endpoints.
3. `LocationRequest` model persists requester, target user, status, expiry, and fulfillment location ID.
4. Server verifies safe-contact permission before creating a request.
5. Server returns last-known location immediately when a request is created.
6. Server emits `location:request` socket event to victim mobile room.
7. Mobile `LocationRequestService` listens for socket requests.
8. Mobile can handle push location request payloads if push is enabled.
9. Mobile captures a fresh point using `LocationBeaconService.getFreshPoint("fresh_request")`.
10. Mobile uploads the fresh point before fulfilling the request.
11. Dashboard shows pending, fulfilled, expired, and failed request states.
12. Expired requests do not remain pending indefinitely.
13. Duplicate socket/push deliveries do not create duplicate location captures.
14. If victim is offline, dashboard shows last-known location and request expiry/failure.
15. Location request does not start SOS or audio.
16. Tests cover authorization, duplicate delivery, expiry, fulfillment, failure, and dashboard update.

## Project-level acceptance criteria for this file

1. The original "safe contact can request location at any time" intent is preserved.
2. The plan clearly distinguishes immediate last-known location from best-effort fresh location.
3. Implementation steps are executable across server, mobile, and web.
4. Dependencies, risks, tests, and acceptance criteria are documented.
