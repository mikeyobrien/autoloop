import {
  isCoordinationTopic,
  isCoreSystemTopic,
  isRoutingTopic,
} from "./topics.js";
import type { JournalEvent } from "./types.js";

export function isPayloadEvent(event: JournalEvent | null): boolean {
  return !!event && event.shape === "payload";
}

export function isSystemEvent(event: JournalEvent | null): boolean {
  if (!event) return false;
  return isCoreSystemTopic(String(event.topic));
}

export function isCoordinationEvent(event: JournalEvent | null): boolean {
  return !!event && isCoordinationTopic(String(event.topic));
}

export function isRoutingEvent(event: JournalEvent | null): boolean {
  if (!event) return false;
  if (isCoordinationEvent(event) || isSystemEvent(event)) return false;
  return isRoutingTopic(String(event.topic));
}
