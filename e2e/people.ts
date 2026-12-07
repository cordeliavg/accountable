/**
 * The sign-in stand-in's made-up people (R55), the same as in
 * backend/accountable/auth/standin.py. The passwords belong to nobody.
 */
export type Person = { email: string; password: string; name: string };

export const ANA: Person = { email: "ana@example.com", password: "sample-ana", name: "Ana Ruiz" };
export const LUIS: Person = { email: "luis@example.com", password: "sample-luis", name: "Luis Ortega" };
export const SAM: Person = { email: "sam@example.com", password: "sample-sam", name: "sam@example.com" };
