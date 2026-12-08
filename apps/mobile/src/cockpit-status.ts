import type { PollingState, TreasureAnalysisTask } from "./api";

export type CockpitTone = "ready" | "active" | "neutral" | "warning";

export function cockpitStatus(
  status?: TreasureAnalysisTask["status"],
  polling?: PollingState,
): { label: string; tone: CockpitTone } {
  if (polling === "offline") return { label: "Offline", tone: "neutral" };
  if (polling === "expired") return { label: "Sitzung abgelaufen", tone: "warning" };
  if (polling === "error") return { label: "Status nicht verfügbar", tone: "warning" };
  switch (status) {
    case undefined: return { label: "Bereit", tone: "ready" };
    case "QUEUED": return { label: "Wartet", tone: "active" };
    case "RUNNING": return { label: "Läuft", tone: "active" };
    case "CHECKPOINTED": return { label: "Zwischenstand", tone: "active" };
    case "SUCCEEDED": return { label: "Abgeschlossen", tone: "ready" };
    case "FAILED": return { label: "Fehlgeschlagen", tone: "warning" };
    case "CANCELLED": return { label: "Abgebrochen", tone: "neutral" };
    default: return { label: "Status unbekannt", tone: "neutral" };
  }
}
