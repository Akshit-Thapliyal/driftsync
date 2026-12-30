const hour = 3_600_000;
const day = 24 * hour;

/** Shown in the app as well, so the words and the deleting can never disagree. */
export const demoHours = 24;
export const unusedDays = 30;

export type ProjectLife = { demo: boolean; createdAt: number; lastUsedAt: number };

/** A demo has a fixed end. Any other project lasts as long as people keep using it. */
export function expiresAt({ demo, createdAt, lastUsedAt }: ProjectLife): number {
  return demo ? createdAt + demoHours * hour : lastUsedAt + unusedDays * day;
}

/** An open app asks for news every few seconds, so its visits are noted only once an hour. */
export function shouldNoteUse(life: ProjectLife, now: number): boolean {
  return !life.demo && now - life.lastUsedAt >= hour;
}
