import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AddedBy, addedByName, addedByText } from "./AddedBy";

const ANA = { id: "a", name: "Ana Ruiz" };
const LUIS = { id: "l", name: "Luis Ortega" };
const ADDED = "2026-12-02T15:00:00Z";
const LATER = "2026-12-03T09:30:00Z";

describe("who added a record and who last changed it (R49)", () => {
  it("says who added it, leaving out Last changed until someone changes it", () => {
    expect(addedByText({ created_by: ANA, updated_by: ANA, created_at: ADDED, updated_at: ADDED })).toBe(
      "Added by Ana Ruiz",
    );
  });

  it("says who last changed it once someone has, the same person or another", () => {
    expect(addedByText({ created_by: ANA, updated_by: LUIS, created_at: ADDED, updated_at: LATER })).toBe(
      "Added by Ana Ruiz · Last changed by Luis Ortega",
    );
    expect(addedByText({ created_by: ANA, updated_by: ANA, created_at: ADDED, updated_at: LATER })).toBe(
      "Added by Ana Ruiz · Last changed by Ana Ruiz",
    );
  });

  it("says the sample data's records came from it, and who changed them since", () => {
    const sample = { created_by: null, updated_by: null, created_at: ADDED, updated_at: ADDED };
    expect(addedByText(sample)).toBe("From the sample data");
    expect(addedByText({ ...sample, updated_by: LUIS, updated_at: LATER })).toBe(
      "From the sample data · Last changed by Luis Ortega",
    );
  });

  it("names the person on a timeline entry, or Sample data", () => {
    expect(addedByName({ created_by: ANA, updated_by: null })).toBe("Ana Ruiz");
    expect(addedByName({ created_by: null, updated_by: null })).toBe("Sample data");
  });

  it("shows the line on the page", () => {
    render(<AddedBy record={{ created_by: ANA, updated_by: LUIS, created_at: ADDED, updated_at: LATER }} />);
    expect(screen.getByText("Added by Ana Ruiz · Last changed by Luis Ortega")).toBeVisible();
  });
});
