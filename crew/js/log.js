// The log only ever grows. Undo adds a "void" entry that points at the one being removed,
// so two phones can never disagree about what happened, only about what has arrived yet.

let counter = 0;

export function newId(now = Date.now()) {
  counter = (counter + 1) % 46656;
  const rand = Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0');
  return now.toString(36) + counter.toString(36).padStart(3, '0') + rand;
}

export function makeEntry(fields, ctx) {
  const now = ctx.now === undefined ? Date.now() : ctx.now;
  return {
    id: newId(now),
    at: now,
    seq: ctx.seq || 0,
    tz: ctx.tz === undefined ? new Date(now).getTimezoneOffset() : ctx.tz,
    eventId: ctx.eventId,
    groupId: ctx.groupId,
    hole: ctx.hole,
    job: ctx.job,
    by: ctx.by || '',
    device: ctx.device || '',
    ...fields,
  };
}

export function makeVoid(entry, ctx) {
  return makeEntry({ type: 'void', ref: entry.id }, { ...ctx, groupId: entry.groupId, hole: entry.hole });
}
