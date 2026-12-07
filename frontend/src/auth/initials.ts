/**
 * A person's initials (R48): the first letters of the first and last words of their display
 * name, in capitals, accents kept: "Ana Ruiz" is "AR", "Ana María de la Cruz" is "AC", "Ana"
 * is "A". Without a display name, the first letter of their email.
 */
import type { Person } from "./supabase";

function firstLetter(word: string): string {
  return Array.from(word)[0]?.toLocaleUpperCase() ?? "";
}

export function initials(person: Pick<Person, "displayName" | "email">): string {
  const words = (person.displayName ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return firstLetter(person.email.trim());
  if (words.length === 1) return firstLetter(words[0]);
  return firstLetter(words[0]) + firstLetter(words[words.length - 1]);
}

/** How the person is shown: their display name, or else their email (R48). */
export function shownName(person: Pick<Person, "displayName" | "email">): string {
  return person.displayName ?? person.email;
}
