import { describe, expect, it } from "vitest";
import { entryText } from "./sentences";

describe("entry sentences (R24, R26, R41, Risk 3)", () => {
  it("writes a stage change from its data", () => {
    const entry = { kind: "stage_change", description: null, details: { from: "proposal", to: "negotiation" } };
    expect(entryText(entry)).toBe("Moved from Proposal to Negotiation");
    expect(entryText({ ...entry, deal: { name: "Guest app rollout" } }, { withSubject: true })).toBe(
      "Guest app rollout moved from Proposal to Negotiation",
    );
  });

  it("writes a deal created at Won", () => {
    expect(entryText({ kind: "stage_change", description: null, details: { from: null, to: "won" } })).toBe(
      "Created in Won",
    );
  });

  it("writes a contact becoming a customer", () => {
    const entry = {
      kind: "status_change",
      description: null,
      details: { from: "qualified", to: "customer", deal_id: 7, deal_name: "Route planning licence" },
      contact: { name: "Marcus Lee" },
    };
    expect(entryText(entry)).toBe("Became a customer: Route planning licence won");
    expect(entryText(entry, { withSubject: true })).toBe("Marcus Lee became a customer: Route planning licence won");
  });

  it("writes a status edit", () => {
    expect(entryText({ kind: "status_change", description: null, details: { from: "lead", to: "qualified" } })).toBe(
      "Status changed from Lead to Qualified",
    );
  });

  it("uses the description for notes, calls and emails", () => {
    expect(entryText({ kind: "call", description: "Called Ana", details: null })).toBe("Called Ana");
  });
});
