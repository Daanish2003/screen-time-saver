/**
 * In-app intent check-in (ticket #62): when a Pass ends the service posts a notification with the owner's
 * intent note; this is the same prompt shown inside the app on the next open, for the case where the
 * notification was missed or notifications are off. Pure; notes come from the local intent_note table.
 */

export interface IntentNoteRow {
  id: string;
  atMillis: number;
  pkg: string;
  note: string;
}

/**
 * Notes to ask about now: the Pass taken at `atMillis` has ended (it lasts `passMs`) and the note is newer
 * than `seenUpTo`, the time of the last note the owner answered. Oldest first.
 */
export function checkinsDue(a: {
  notes: IntentNoteRow[];
  now: number;
  passMs: number;
  seenUpTo: number;
}): IntentNoteRow[] {
  return a.notes
    .filter(
      (n) => n.note.trim().length > 0 && n.atMillis > a.seenUpTo && n.atMillis + a.passMs <= a.now,
    )
    .sort((x, y) => x.atMillis - y.atMillis);
}
