const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 characters, no look-alikes

/** 32 characters of 5 random bits each: 160 bits. */
export function newToken(): string {
  return randomText(32);
}

export function newProjectId(): string {
  return randomText(16);
}

/** Only the hash is stored, so a leaked database does not leak working links. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function randomText(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}
