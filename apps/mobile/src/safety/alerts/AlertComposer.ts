import { SafeContact, SafetyAlert } from "../types";

export function composeAlertMessage(alert: SafetyAlert, contact: SafeContact) {
  const location = alert.location;
  const mapLink = location
    ? `https://maps.google.com/?q=${location.lat},${location.lon}`
    : "Location pending";

  return [
    `${alert.severity.toUpperCase()} from Ana`,
    `Reason: ${alert.reason}`,
    `Location: ${mapLink}`,
    `Accuracy: ${location?.accuracyMeters ?? "unknown"}m`,
    `Battery: ${location?.batteryPct ?? "unknown"}%`,
    `Audio: /safety/alerts/${alert.id}/audio`,
    `Alert ID: ${alert.id}`,
    `Acknowledge: /safety/alerts/${alert.id}/ack`,
    `Contact: ${contact.name}`,
  ].join("\n");
}
