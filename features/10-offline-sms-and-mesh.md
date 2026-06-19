# Feature 10: Offline Functionality With SMS + Mesh

## Existing Solution Fit

Vani validates the offline-first emergency pattern: React Native app, offline emergency guidance, SOS SMS, GPS link, and “must work with or without internet” philosophy. For SMS, Expo SMS opens the system SMS UI rather than silently sending. On Android, native `SmsManager` can send SMS programmatically with the proper telephony feature and permissions.

## Custom Implementation

Offline hierarchy:

```text
SOS triggered
  -> save alert locally
  -> try backend
  -> if backend fails:
       broadcast mesh envelope
       try Android direct SMS if available
       open SMS composer if direct SMS unavailable
       start local audio recording
  -> keep retrying backend
```

Android direct SMS native module:

```kotlin
class DirectSmsModule : ReactContextBaseJavaModule {
  @ReactMethod
  fun sendSms(phoneNumber: String, message: String, promise: Promise) {
    try {
      val smsManager = SmsManager.getDefault()
      smsManager.sendTextMessage(phoneNumber, null, message, null, null)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SMS_FAILED", e)
    }
  }
}
```

iOS path:

- Use `expo-sms` composer.
- Rely on mesh relay or backend channels for automatic send.

## Mesh Path

See the mesh relay implementation in the overview. The feature depends on:

```text
apps/mobile/src/safety/mesh/MeshService.ts
apps/mobile/src/safety/mesh/MeshEnvelope.ts
apps/mobile/src/safety/mesh/transports/MeshTransport.ts
apps/mobile/src/safety/mesh/transports/MockMeshTransport.ts
apps/mobile/src/safety/mesh/transports/BridgefyTransport.ts
apps/mobile/src/safety/mesh/transports/NearbyConnectionsTransport.android.ts
apps/mobile/src/safety/mesh/transports/MultipeerTransport.ios.ts
apps/server/src/modules/safety/controllers/mesh.controller.ts
apps/server/src/modules/safety/services/MeshIngestService.ts
```

Mesh relay behavior:

1. Device A is offline and triggers SOS.
2. Device A saves the alert locally.
3. Device A broadcasts a signed mesh envelope.
4. Device B receives and dedupes the envelope.
5. Device B has internet, so it posts `/safety/mesh/ingest`.
6. Server creates or updates alert with `sourceTransport = "mesh"`.
7. Dashboard shows “Delivered via mesh relay.”
8. Normal server delivery channels fan out after relay ingest.

## Acceptance Criteria

- With internet off, SOS is saved.
- Mesh envelope broadcasts.
- Android device can send SMS directly in sideload/demo build.
- iOS opens prefilled SMS composer or waits for relay.
- Relay device can ingest SOS to backend.
- Dashboard shows mesh-delivered SOS.
