# Feature 3: Location Request At Any Time

## Existing Solution Fit

Use Locatr’s Socket.io + backend + web dashboard. Add push as fallback. Expo Notifications supports obtaining device push tokens and notification listeners.

## Custom Implementation

Backend:

```ts
POST /safety/location/request
```

Request body:

```json
{
  "targetUserId": "user_123",
  "requesterContactId": "contact_456"
}
```

Server:

```ts
socket.to(targetUserId).emit("location:request", { requestId });
await push.send(targetUserId, {
  type: "LOCATION_REQUEST",
  requestId,
});
```

Mobile:

```ts
async function handleLocationRequest(requestId: string) {
  const point = await LocationBeaconService.getFreshPoint("fresh_request");
  await AlertApi.postLocation(point);
  await AlertApi.fulfillLocationRequest(requestId, point.id);
}
```

Request payload:

```ts
type LocationRequest = {
  id: string;
  requesterContactId: string;
  targetUserId: string;
  status: "pending" | "fulfilled" | "expired" | "failed";
  createdAt: string;
  expiresAt: string;
};
```

Mobile service:

```ts
class LocationRequestService {
  subscribeToSocketRequests(): void;
  subscribeToPushRequests(): void;
  async handleRequest(requestId: string): Promise<void>;
}
```

## Demo Shortcut

Because push setup can waste hackathon time, ensure socket path works when app is open.

## Acceptance Criteria

- Safe contact clicks button.
- Victim phone receives event.
- Fresh point appears on dashboard.
- If phone is offline, dashboard displays last-known location and timestamp.
