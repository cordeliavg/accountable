import { describe, expect, it } from "vitest";
import { initials, shownName } from "./initials";

const named = (displayName: string | null, email = "someone@example.com") => ({ displayName, email });

describe("initials (R48)", () => {
  it.each([
    ["Ana Ruiz", "AR"],
    ["Ana María de la Cruz", "AC"],
    ["Ana", "A"],
    ["Álvaro Peña", "ÁP"],
    ["  luis   ortega  ", "LO"],
  ])("%s gives %s", (name, expected) => {
    expect(initials(named(name))).toBe(expected);
  });

  it("is the email's first letter without a display name", () => {
    expect(initials(named(null, "sam@example.com"))).toBe("S");
    expect(initials(named("   ", "élise@example.com"))).toBe("É");
  });

  it("shows the person by display name, or else email", () => {
    expect(shownName(named("Ana Ruiz"))).toBe("Ana Ruiz");
    expect(shownName(named(null, "sam@example.com"))).toBe("sam@example.com");
  });
});
