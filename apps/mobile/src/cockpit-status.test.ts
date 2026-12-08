import { describe, expect, it } from "vitest";
import { cockpitStatus } from "./cockpit-status";

describe("Cockpit-Status", () => {
  it.each([
    [undefined, "Bereit"], ["QUEUED", "Wartet"], ["RUNNING", "Läuft"],
    ["CHECKPOINTED", "Zwischenstand"], ["SUCCEEDED", "Abgeschlossen"],
    ["FAILED", "Fehlgeschlagen"], ["CANCELLED", "Abgebrochen"], ["NEW", "Status unbekannt"],
  ])("labels %s as %s without inventing results", (status, label) => {
    expect(cockpitStatus(status).label).toBe(label);
  });

  it.each([
    ["offline", "Offline"], ["expired", "Sitzung abgelaufen"], ["error", "Status nicht verfügbar"],
  ] as const)("shows %s instead of stale running status", (polling, label) => {
    expect(cockpitStatus("RUNNING", polling).label).toBe(label);
  });
});
