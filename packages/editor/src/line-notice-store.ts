// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** De dokumenter, beskeden om lige linjer allerede er vist for (appens lokale lager). */
export const LINE_NOTICE_KEY = 'schemawerk.lineNotice';
const LIMIT = 200;

function seen(): string[] {
  try {
    const value: unknown = JSON.parse(globalThis.localStorage?.getItem(LINE_NOTICE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export const wasLineNoticeShown = (docId: string) => seen().includes(docId);

export function markLineNoticeShown(docId: string): void {
  try {
    const next = [docId, ...seen().filter((id) => id !== docId)].slice(0, LIMIT);
    globalThis.localStorage?.setItem(LINE_NOTICE_KEY, JSON.stringify(next));
  } catch {
    // Uden lager vises beskeden blot igen næste gang.
  }
}
