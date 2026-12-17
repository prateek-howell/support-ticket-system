import { describe, expect, it } from "vitest";
import { createInitialState, DEFAULT_PRIORITY, DEFAULT_SLA_POLICIES } from "@/lib/helpdesk";

describe("Helpdesk initial state", () => {
  it("starts without demo or seeded records", () => {
    const state = createInitialState();

    expect(state.users).toEqual([]);
    expect(state.tickets).toEqual([]);
    expect(state.notifications).toEqual([]);
    expect(state.departments).toEqual([]);
    expect(state.teams).toEqual([]);
    expect(state.domains).toEqual([]);
  });

  it("uses Normal as the default priority", () => {
    expect(DEFAULT_PRIORITY).toBe("Normal");
  });

  it("provides default SLA policies", () => {
    expect(DEFAULT_SLA_POLICIES.Low).toBeDefined();
    expect(DEFAULT_SLA_POLICIES.Normal).toBeDefined();
    expect(DEFAULT_SLA_POLICIES.High).toBeDefined();
    expect(DEFAULT_SLA_POLICIES.Critical).toBeDefined();
  });
});
