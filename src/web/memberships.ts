import { z } from 'zod';
import { roles } from '../core/api';

/** Projects opened in this browser. The token is what gives access, so treat it like a key. */
const membershipSchema = z.object({
  projectId: z.string(),
  name: z.string(),
  role: z.enum(roles),
  token: z.string(),
  /** Only the browser that created the project knows both links. */
  links: z.object({ headOffice: z.string(), field: z.string() }).optional(),
});
export type Membership = z.infer<typeof membershipSchema>;

const storageKey = 'driftsync.projects';
const personKey = 'driftsync.person';

export function listMemberships(): Membership[] {
  try {
    return z.array(membershipSchema).parse(JSON.parse(localStorage.getItem(storageKey) ?? '[]'));
  } catch {
    return [];
  }
}

export function findMembership(projectId: string): Membership | undefined {
  return listMemberships().find((saved) => saved.projectId === projectId);
}

export function saveMembership(membership: Membership): void {
  const others = listMemberships().filter((saved) => saved.projectId !== membership.projectId);
  localStorage.setItem(storageKey, JSON.stringify([membership, ...others]));
}

/** Only the link is forgotten. Opening it again finds the answers still stored here. */
export function forgetMembership(projectId: string): void {
  const others = listMemberships().filter((saved) => saved.projectId !== projectId);
  localStorage.setItem(storageKey, JSON.stringify(others));
}

export function readPerson(): string {
  return localStorage.getItem(personKey) ?? '';
}

export function savePerson(name: string): void {
  localStorage.setItem(personKey, name);
}

export function projectLink(projectId: string, token: string): string {
  // Browsers never send the part after "#" to a server, so the token stays out of page logs.
  return `${location.origin}/p/${projectId}#${token}`;
}
