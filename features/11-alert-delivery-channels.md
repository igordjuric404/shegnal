# Feature 11: Multiple Alert-Sending Channels

## Existing Solution Fit

This belongs in backend adapters. Twilio handles SMS and voice. Telegram Bot API is simple HTTP. WhatsApp works through Meta Cloud API or Twilio sandbox/templates.

## Custom Implementation

Create channel interface:

```ts
export interface AlertChannel {
  name: DeliveryChannel;
  send(alert: SafetyAlert, contact: SafeContact): Promise<DeliveryAttempt>;
}
```

Adapters:

```text
SocketChannel
PushChannel
TwilioSmsChannel
TelegramChannel
WhatsAppChannel
TwilioVoiceChannel
EmailChannel
```

Delivery strategy:

```ts
const channelsForWarning = ["socket", "push", "telegram", "sms"];
const channelsForSOS = [
  "socket",
  "push",
  "sms",
  "telegram",
  "whatsapp",
  "voice_call",
  "email",
];
```

Backend `DeliveryGateway`:

```ts
class DeliveryGateway {
  async fanOutAlert(alert: SafetyAlert): Promise<void> {
    await this.socket.send(alert);
    await this.push.send(alert);
    await this.sms.send(alert);
    await this.telegram.send(alert);
    await this.whatsapp.send(alert);
    await this.voiceCall.send(alert);
    await this.email.send(alert);
  }
}
```

Recommended hackathon channel order:

1. Socket.io dashboard.
2. Push notification.
3. Twilio SMS.
4. Telegram bot.
5. WhatsApp sandbox/template.
6. Twilio voice call to safe contact.
7. Email.

Twilio is the easiest backend SMS and voice-call option. Telegram Bot API is an HTTP interface for bots, so it is easy to integrate for demo notifications. WhatsApp Business/Cloud or Twilio WhatsApp works for demos, but outbound notification messages generally need approved templates or sandbox setup.

## Message Format

```text
SOS from Ana
Reason: tap pattern
Location: https://maps.google.com/?q=44.8125,20.4612
Accuracy: 18m
Battery: 73%
Audio: <dashboard link>
Alert ID: abc123
Acknowledge: <link>
```

## Server Environment

```env
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
TWILIO_SAFE_CONTACT_NUMBER=

TELEGRAM_BOT_TOKEN=
TELEGRAM_SAFE_CHAT_ID=

WHATSAPP_PROVIDER=twilio
WHATSAPP_FROM=whatsapp:+14155238886
WHATSAPP_TO=whatsapp:+...
```

## Dashboard

Delivery matrix:

| Channel    | Status              |
| ---------- | ------------------- |
| Socket     | delivered           |
| Push       | sent                |
| SMS        | sent                |
| Telegram   | delivered           |
| WhatsApp   | queued              |
| Voice call | answered            |
| Email      | sent                |
| Mesh       | relayed by Device B |

## Acceptance Criteria

- Dashboard shows channel waterfall.
- At least 3 external channels actually fire during demo.
- Failed channels show failure instead of blocking whole SOS.
- Only safe-contact delivery channels are included.
