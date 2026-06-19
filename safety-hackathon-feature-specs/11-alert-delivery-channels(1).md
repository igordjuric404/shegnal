# Feature 11: Multiple Alert-Sending Channels

# Executive Summary

This file expands the multiple alert-sending channels plan into an implementation-ready blueprint.

The original intent is preserved: SOS and warning alerts should not depend only on in-app messaging. The backend should fan out alerts through multiple channels such as Socket.io dashboard, push, SMS, Telegram, WhatsApp, voice call, email, and mesh status where applicable. The existing plan already defines an `AlertChannel` interface, delivery strategy, environment variables, recommended order, message format, and dashboard delivery matrix. This expanded specification turns those into concrete models, adapters, retry behavior, status tracking, channel-specific requirements, templates, tests, and acceptance criteria.

Primary implementation goal:

```text
Alert created
  -> DeliveryGateway selects channels based on alert type
  -> each channel attempts delivery independently
  -> failures are recorded but do not block other channels
  -> dashboard shows waterfall/status matrix
```

Hackathon priority: make at least three external channels work live, ideally Twilio SMS, Telegram, and Twilio voice call, plus Socket.io dashboard. WhatsApp can use sandbox/template if available. Email can be a simple fallback.

# Global Dependencies

## Required project dependencies

- Backend Node.js / Express / TypeScript.
- MongoDB.
- Socket.io.
- Alert model and AlertService.
- SafeContact model with contact methods and channel permissions.
- Web dashboard delivery matrix.
- Feature 10 mesh channel if mesh relay is implemented.
- Feature 12 audio dashboard link for SOS messages.

## Server packages

```bash
yarn add twilio axios node-telegram-bot-api nodemailer nanoid zod
```

If push via Expo:

```bash
yarn add expo-server-sdk
```

If using Firebase push instead, use Firebase Admin SDK.

## Documentation references

- Twilio Programmable Messaging quickstart: https://www.twilio.com/docs/messaging/quickstart
- Twilio Programmable Voice: https://www.twilio.com/docs/voice
- Twilio outbound calls: https://www.twilio.com/docs/voice/tutorials/how-to-make-outbound-phone-calls
- Telegram Bot API: https://core.telegram.org/bots/api
- WhatsApp Cloud API templates: https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-account/message-template-api/
- Expo Notifications: https://docs.expo.dev/versions/latest/sdk/notifications/

## Environment variables

```env
# Twilio SMS/Voice
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
TWILIO_SAFE_CONTACT_NUMBER=
TWILIO_VOICE_STATUS_CALLBACK_URL=

# Telegram
TELEGRAM_BOT_TOKEN=
TELEGRAM_SAFE_CHAT_ID=

# WhatsApp through Twilio or Meta
WHATSAPP_PROVIDER=twilio
WHATSAPP_FROM=whatsapp:+14155238886
WHATSAPP_TO=whatsapp:+...
WHATSAPP_TEMPLATE_NAME=safety_alert

# Email
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=

# Push
EXPO_ACCESS_TOKEN=
PUSH_PROVIDER=expo

# Dashboard
SAFETY_DASHBOARD_BASE_URL=

# Demo controls
SAFETY_ENABLE_EXTERNAL_CHANNELS=true
SAFETY_ENABLE_MOCK_CHANNELS=true
SAFETY_DELIVERY_DEMO_MODE=true
```

## Assumptions

1. Safe contacts are preconfigured for hackathon.
2. Warning and SOS use different channel sets.
3. All channel attempts must be recorded.
4. Channel failure should never prevent alert creation.
5. For demo, provider credentials may point to the presenter's phone/chat.

### Expanded Implementation Plan

## 1. Define delivery types

Create or update:

```text
apps/server/src/modules/safety/delivery.types.ts
apps/mobile/src/safety/types.ts
```

Types:

```ts
export type DeliveryChannel =
  | "socket"
  | "push"
  | "sms"
  | "telegram"
  | "whatsapp"
  | "email"
  | "voice_call"
  | "mesh"
  | "mock_police";

export type DeliveryAttemptStatus =
  | "queued"
  | "sending"
  | "sent"
  | "delivered"
  | "failed"
  | "acknowledged"
  | "skipped";

export type DeliveryAttempt = {
  id: string;
  alertId: string;
  contactId?: string;
  channel: DeliveryChannel;
  status: DeliveryAttemptStatus;
  providerMessageId?: string;
  providerStatus?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
};

export type AlertChannelContext = {
  dashboardUrl: string;
  locationUrl?: string;
  audioUrl?: string;
  safeContact?: SafeContact;
  demoMode: boolean;
};

export interface AlertChannel {
  name: DeliveryChannel;
  isEnabled(): boolean;
  canSend(alert: SafetyAlert, contact?: SafeContact): boolean;
  send(alert: SafetyAlert, contact: SafeContact | null, context: AlertChannelContext): Promise<DeliveryAttempt>;
}
```

## 2. Add delivery attempt model

Create:

```text
apps/server/src/modules/safety/models/DeliveryAttempt.model.ts
```

Schema:

```ts
const DeliveryAttemptSchema = new Schema(
  {
    alertId: { type: String, required: true, index: true },
    contactId: { type: String, index: true },
    channel: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["queued", "sending", "sent", "delivered", "failed", "acknowledged", "skipped"],
      default: "queued",
      index: true,
    },
    providerMessageId: String,
    providerStatus: String,
    error: String,
    metadata: Schema.Types.Mixed,
  },
  { timestamps: true }
);

DeliveryAttemptSchema.index({ alertId: 1, channel: 1, contactId: 1 });
```

Methods/service:

```ts
createAttempt(...)
markSending(...)
markSent(...)
markDelivered(...)
markFailed(...)
markAcknowledged(...)
```

## 3. Implement message composer

Create:

```text
apps/server/src/modules/safety/services/AlertMessageComposer.ts
```

Methods:

```ts
composeSms(alert, context): string;
composeTelegram(alert, context): string;
composeWhatsAppTemplateParams(alert, context): Record<string, string>;
composeEmail(alert, context): { subject: string; text: string; html: string };
composeVoiceTwiml(alert, context): string;
```

Message rules:

1. Include alert type:
   - `WARNING` or `SOS`.
2. Include user display name.
3. Include reason label.
4. Include location URL if available.
5. Include accuracy if available.
6. Include timestamp.
7. Include alert ID.
8. Include dashboard URL.
9. Include audio URL only for SOS if Feature 12 provides room/dashboard link.
10. Keep SMS concise.

SMS example:

```text
SOS from Ana. Reason: tap pattern. Location: https://maps.google.com/?q=44.8125,20.4612 Accuracy: 18m. Audio/Dashboard: https://... Alert: abc123
```

Telegram/email can include more detail.

## 4. Implement channel adapters

Create directory:

```text
apps/server/src/modules/safety/channels/
```

### SocketChannel

File:

```text
SocketChannel.ts
```

Behavior:

1. Emit to dashboard room(s).
2. Emit to safe contact user sockets if safe contact is an app user.
3. Return `delivered` if emit call succeeds locally.
4. Return `sent` if no dashboard socket is connected but event is queued/recorded.

### PushChannel

File:

```text
PushChannel.ts
```

Behavior:

1. Look up push tokens for safe contact.
2. If no token, return `skipped`.
3. Send push payload:
   - title: `SOS from Ana` or `Warning for Ana`.
   - body: concise reason/location status.
   - data: `{ alertId, type, dashboardUrl }`.
4. Record provider receipt/message ID if available.
5. If provider returns invalid token, mark failed and optionally deactivate token.

### TwilioSmsChannel

File:

```text
TwilioSmsChannel.ts
```

Behavior:

1. Verify env vars exist.
2. Choose recipient:
   - contact phone if available,
   - demo fallback `TWILIO_SAFE_CONTACT_NUMBER`.
3. Compose SMS.
4. Call Twilio messages API.
5. Store Twilio SID as providerMessageId.
6. Return `sent`.
7. On provider error, return failed with code/message.

### TelegramChannel

File:

```text
TelegramChannel.ts
```

Behavior:

1. Verify `TELEGRAM_BOT_TOKEN`.
2. Choose chat ID:
   - contact telegram chat ID if stored,
   - demo fallback `TELEGRAM_SAFE_CHAT_ID`.
3. Use Bot API `sendMessage`.
4. Include dashboard URL.
5. Store message ID.
6. Handle "chat not found" or "bot not started" as failed/skipped.

### WhatsAppChannel

File:

```text
WhatsAppChannel.ts
```

Behavior for Twilio WhatsApp:

1. Verify WhatsApp env vars.
2. Use Twilio messages API with `from=whatsapp:<number>`, `to=whatsapp:<number>`.
3. If sandbox requires join code, document in runbook.
4. If template required, use configured template parameters.
5. Return `queued` or `sent` depending provider response.

Behavior for Meta Cloud API if used:

1. Verify permanent/access token.
2. Send template message payload.
3. Store message ID.
4. Handle template not approved as failed.

### TwilioVoiceChannel

File:

```text
TwilioVoiceChannel.ts
```

Behavior:

1. Verify Twilio Voice env vars.
2. Compose TwiML with `<Say>` message.
3. Call Twilio `calls.create`.
4. Recipient:
   - safe contact phone,
   - demo fallback.
5. Store call SID.
6. Return `sent`.
7. Optional status callback updates attempt to answered/completed later.

### EmailChannel

File:

```text
EmailChannel.ts
```

Behavior:

1. Verify SMTP env vars.
2. Use contact email.
3. If no email, return `skipped`.
4. Send text and HTML email.
5. Store SMTP message ID if available.

### Mesh channel

Mesh is not a provider adapter in normal server fanout. It appears as a `DeliveryAttempt` with channel `mesh` when `/mesh/ingest` receives an envelope. Do not rebroadcast mesh from server unless a special bridge exists.

## 5. Implement `DeliveryGateway`

Create or update:

```text
apps/server/src/modules/safety/services/DeliveryGateway.ts
```

Pseudo-code:

```ts
export class DeliveryGateway {
  constructor(
    private readonly channels: AlertChannel[],
    private readonly attemptRepo: DeliveryAttemptRepository
  ) {}

  async fanOutAlert(alert: SafetyAlert): Promise<DeliveryAttempt[]> {
    const contacts = await this.getContactsForAlert(alert);
    const attempts: DeliveryAttempt[] = [];

    for (const contact of contacts) {
      for (const channel of this.channelsFor(alert, contact)) {
        const attempt = await this.sendOne(alert, contact, channel);
        attempts.push(attempt);
        this.emitDeliveryUpdate(alert.id, attempt);
      }
    }

    return attempts;
  }
}
```

Channel selection:

```ts
const channelsForWarning: DeliveryChannel[] = ["socket", "push", "telegram", "sms"];

const channelsForSOS: DeliveryChannel[] = [
  "socket",
  "push",
  "sms",
  "telegram",
  "whatsapp",
  "voice_call",
  "email",
];
```

Execution rules:

1. Create attempt with `queued`.
2. Mark `sending`.
3. Call adapter.
4. Mark final status.
5. Catch all errors and record failed attempt.
6. Continue to next channel.
7. Emit `alert:delivery-updated` after each attempt.
8. Do not send channels disabled in env.
9. Do not send to contact if contact has opted out/permission disabled for that alert type.
10. For warning, do not call voice call unless specifically configured.
11. For SOS, voice call can be delayed until after SMS/push or sent immediately for demo.

## 6. Add acknowledgment endpoint

Create:

```text
POST /safety/alerts/:alertId/ack
```

Behavior:

1. Safe contact opens dashboard link or clicks acknowledge.
2. Server marks alert acknowledgment.
3. Mark relevant delivery attempts `acknowledged`.
4. Emit `alert:acknowledged`.
5. Dashboard updates.

Acknowledge link format:

```text
https://dashboard/safety/alerts/:alertId?ackToken=<token>
```

For hackathon, a simple alert ID link is acceptable, but tokenized link is better if easy.

## 7. Add delivery matrix web component

Create:

```text
apps/web/src/features/safety/components/DeliveryMatrix.tsx
```

Required columns:

```text
Channel | Contact | Status | Last Updated | Details
```

Statuses:

- queued
- sending
- sent
- delivered
- failed
- acknowledged
- skipped

Display rules:

1. Failed rows show error tooltip.
2. Skipped rows show reason, such as "no phone number".
3. Voice call row shows call SID/status if available.
4. Mesh row shows relay badge if alert source is mesh.
5. Matrix updates via socket `alert:delivery-updated`.
6. Matrix fetches current attempts on page load.

## 8. Add provider setup runbook

Create:

```text
docs/hackathon-alert-channels-runbook.md
```

Include:

1. How to set Twilio env vars.
2. How to verify Twilio number.
3. How to set Telegram bot token:
   - create bot with BotFather,
   - start chat,
   - get chat ID.
4. WhatsApp sandbox setup:
   - join sandbox,
   - configure `WHATSAPP_FROM/TO`.
5. SMTP setup or use mock email.
6. Which phone numbers/chats will receive demo alerts.
7. How to disable external channels during dry run.

### Dependencies and Interactions

## Files created or changed

Server:

```text
apps/server/src/modules/safety/delivery.types.ts
apps/server/src/modules/safety/models/DeliveryAttempt.model.ts
apps/server/src/modules/safety/services/DeliveryGateway.ts
apps/server/src/modules/safety/services/AlertMessageComposer.ts
apps/server/src/modules/safety/channels/SocketChannel.ts
apps/server/src/modules/safety/channels/PushChannel.ts
apps/server/src/modules/safety/channels/TwilioSmsChannel.ts
apps/server/src/modules/safety/channels/TelegramChannel.ts
apps/server/src/modules/safety/channels/WhatsAppChannel.ts
apps/server/src/modules/safety/channels/TwilioVoiceChannel.ts
apps/server/src/modules/safety/channels/EmailChannel.ts
apps/server/src/modules/safety/controllers/alert.controller.ts
```

Web:

```text
apps/web/src/features/safety/components/DeliveryMatrix.tsx
apps/web/src/features/safety/components/AlertTimeline.tsx
apps/web/src/features/safety/hooks/useSafetySocket.ts
```

Docs:

```text
docs/hackathon-alert-channels-runbook.md
```

## Feature interactions

- Feature 1 location link appears in messages.
- Feature 2 warnings use warning channel set.
- Feature 10 mesh ingest creates mesh delivery attempts.
- Feature 12 audio link appears in SOS messages.
- Feature 13 mock police or reverse audio uses SOS context.

### Edge Cases and Risks

1. Twilio trial accounts may only send to verified numbers.
2. Telegram bot cannot message a user until user starts the bot/chat.
3. WhatsApp templates may require approval or sandbox join.
4. SMTP credentials may fail.
5. Push tokens may be invalid/stale.
6. One contact may lack phone/email/chat IDs.
7. Provider rate limits may apply.
8. Channel sends can be slow; do not block HTTP alert creation too long.
9. Duplicate alerts can cause duplicate messages if idempotency missing.
10. Warning and SOS channel sets must not be accidentally swapped.
11. External channels can create real notifications during tests; use demo numbers.
12. Provider secrets must not be committed.

Mitigations:

1. Use `.env.example` with empty placeholders.
2. Add mock channels for local tests.
3. Catch and record every channel error.
4. Keep Twilio/Telegram as primary external demo channels.
5. Add a global `SAFETY_ENABLE_EXTERNAL_CHANNELS` kill switch.

# Implementation Order

1. Add delivery types and model.
2. Implement `AlertMessageComposer`.
3. Implement `SocketChannel`.
4. Implement `DeliveryGateway` with mock/test channels.
5. Add delivery matrix UI and socket updates.
6. Implement Twilio SMS.
7. Implement Telegram.
8. Implement Twilio Voice.
9. Implement Email.
10. Implement Push if tokens exist.
11. Implement WhatsApp sandbox/template.
12. Add acknowledgment endpoint.
13. Add runbook and environment docs.
14. Add tests.

# add tests

## Unit tests: message composer

1. SOS with location:
   - Expected SMS includes SOS, name, reason, maps URL, alert ID.

2. Warning with location:
   - Expected message says WARNING, not SOS.

3. Missing location:
   - Expected message says location unavailable.

4. Long dashboard/audio URL:
   - Expected SMS remains within configured length or still acceptable.

5. Voice TwiML:
   - Expected valid XML containing alert type and location coordinates.

## Unit tests: channel selection

1. Warning alert:
   - Expected channels: socket, push, telegram, sms.

2. SOS alert:
   - Expected channels: socket, push, sms, telegram, whatsapp, voice_call, email.

3. Contact without phone:
   - SMS and voice return skipped.

4. Contact without Telegram chat:
   - Telegram returns skipped unless demo chat ID exists.

5. External channels disabled:
   - Only socket/mock channels run.

## Unit tests: DeliveryGateway

1. All channels success:
   - Expected attempts created for each selected channel.

2. One channel throws:
   - Expected failed attempt recorded and next channel still runs.

3. Adapter disabled:
   - Expected skipped or absent based on design.

4. Delivery update emitted:
   - Expected socket emit called after each attempt.

5. Duplicate alert fanout:
   - If called twice with same alert/contact/channel, expected idempotency or explicitly creates retry attempt with retry marker.

## Unit tests: adapters

Mock provider clients.

1. Twilio SMS success stores message SID.
2. Twilio SMS missing env returns skipped/failed.
3. Telegram success stores message ID.
4. Telegram chat not found returns failed.
5. WhatsApp missing template returns failed/skipped.
6. Voice call success stores call SID.
7. Email success stores message ID.
8. Push invalid token marks failed and deactivates token if implemented.

## Integration tests

1. Create SOS alert.
2. DeliveryGateway creates attempts.
3. Socket dashboard receives delivery updates.
4. Delivery matrix fetches attempts.
5. Acknowledge endpoint marks attempts acknowledged.
6. Mesh-ingested alert includes mesh row and normal fanout.

## Manual tests

1. Configure Twilio SMS to presenter's phone.
2. Configure Telegram bot chat.
3. Trigger warning.
4. Confirm Telegram or SMS receives warning.
5. Trigger SOS.
6. Confirm SMS, Telegram, and voice call fire.
7. Open dashboard.
8. Confirm delivery matrix statuses update.
9. Disable one provider env var.
10. Trigger SOS again.
11. Confirm failed/skipped channel does not block others.

# add acceptance criteria

## Feature-level acceptance criteria

1. `AlertChannel` interface exists.
2. `DeliveryGateway` fans out alerts by alert type.
3. `DeliveryAttempt` model persists each channel attempt.
4. Channel failure is recorded and does not block other channels.
5. Warning channel set differs from SOS channel set.
6. Socket channel updates dashboard.
7. Twilio SMS adapter works or fails with recorded error.
8. Telegram adapter works or fails with recorded error.
9. Twilio voice adapter works or fails with recorded error.
10. WhatsApp adapter exists and supports sandbox/template configuration or returns skipped with reason.
11. Email adapter exists or returns skipped with reason if unconfigured.
12. Push channel exists or is explicitly skipped if no push tokens.
13. Message composer includes type, user, reason, location, timestamp, alert ID, and dashboard/audio links when available.
14. Delivery matrix displays status for each channel.
15. At least three external/demo channels can fire during hackathon demo.
16. Acknowledgment endpoint updates alert/delivery status.
17. Tests cover composer, selection, gateway, adapters, dashboard, and failure isolation.

## Project-level acceptance criteria for this file

1. The original multi-channel alert delivery intent is preserved.
2. The plan is detailed enough to implement each adapter.
3. Dependencies, credentials, risks, tests, and acceptance criteria are explicit.
