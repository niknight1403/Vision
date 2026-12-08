import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, Image, Pressable, SafeAreaView, ScrollView, StyleSheet,
  Text, TextInput, View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { cockpitStatus } from "./src/cockpit-status";
import {
  ApiClient, ApiError, isPollableTaskStatus, pollTaskStatus,
  type Deal, type PollSnapshot, type PollingState, type TreasureAnalysisTask,
} from "./src/api";

const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

const roleLabels: Record<string, string> = {
  visual_identification: "Bild- & Modell-Erkennung",
  market_research: "Markt- & Verkaufspreise",
  collector_rarity: "Sammlerwert & Seltenheit",
  technical_parts: "Technik & Ersatzteile",
  restoration: "Zustand & Restaurierung",
  risk_authenticity: "Risiko & Echtheitsindikatoren",
};
const money = (minor: number | null, currency = "EUR") =>
  minor === null ? "Keine belastbare Bewertung" :
    new Intl.NumberFormat("de-DE", { style: "currency", currency }).format(minor / 100);

/** Maps a typed client error to a short, non-technical UI message. */
function errorText(cause: unknown): string {
  if (!(cause instanceof ApiError)) return "UNBEKANNTER_FEHLER · Bitte erneut versuchen.";
  switch (cause.kind) {
    case "network":
      return "NETZFEHLER · Keine Verbindung zur API. Der letzte Stand bleibt sichtbar.";
    case "timeout":
      return "ZEITUEBERSCHREITUNG · Die API hat nicht rechtzeitig geantwortet.";
    case "aborted":
      return "ABGEBROCHEN · Die Anfrage wurde beendet.";
    case "session_expired":
      return "SITZUNG ABGELAUFEN · Bitte erneut anmelden.";
    case "rate_limited":
      return cause.retryAfterMs
        ? `RATE-LIMIT · Zu viele Anfragen. Erneut in ${Math.ceil(cause.retryAfterMs / 1000)} s.`
        : "RATE-LIMIT · Zu viele Anfragen. Bitte kurz warten.";
    case "server":
      return `SERVERFEHLER${cause.status ? ` ${cause.status}` : ""} · Bitte erneut versuchen.`;
    case "invalid_json":
      return "UNGUELTIGE_ANTWORT · Die API-Antwort war nicht lesbar.";
    default:
      return cause.code ? `${cause.message} · ${cause.code}` : cause.message;
  }
}

const pollNote = (state: PollingState | undefined): string | null => {
  if (state === "offline") {
    return "OFFLINE · Keine Verbindung. Der letzte Stand bleibt sichtbar, die App fragt mit wachsendem Abstand erneut.";
  }
  if (state === "error") {
    return "POLLING_FEHLER · Die Statusabfrage ist endgueltig fehlgeschlagen. Erneut pruefen startet einen neuen Versuch.";
  }
  if (state === "expired") return "SITZUNG ABGELAUFEN · Bitte erneut anmelden.";
  return null;
};

function Panel({ children }: { children: React.ReactNode }) {
  return <View style={styles.panel}>{children}</View>;
}
function ActionButton({ title, onPress, disabled = false }: {
  title: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      accessibilityState={{ disabled }} style={({ pressed }) => [styles.button, (pressed || disabled) && styles.buttonMuted]}>
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}
function TaskResult({ task, pollState, onRetry }: {
  task: TreasureAnalysisTask; pollState?: PollingState; onRetry: () => void;
}) {
  const assessment = task.result?.assessment;
  const visual = task.result?.visual_inspection;
  const isPolling = task.status === "QUEUED" || task.status === "RUNNING" || task.status === "CHECKPOINTED";
  const note = pollNote(pollState);
  return (
    <Panel>
      <View style={styles.rowBetween}>
        <Text style={styles.panelTitle}>Agenten-Ergebnis</Text>
        <Text style={styles.status}>{isPolling ? `POLLING · ${task.status}` : task.status}</Text>
      </View>
      {visual && (
        <View style={styles.subPanel}>
          <Text style={styles.itemTitle}>Visuelle Identifikation</Text>
          <Text style={styles.bodyText}>Modell: {visual.exact_model ?? "Unbekannt"}</Text>
          <Text style={styles.bodyText}>Zustand: {visual.condition_grade ?? "Unklar"}</Text>
          {!!visual.details && <Text style={styles.muted}>{visual.details}</Text>}
        </View>
      )}
      {assessment ? (
        <>
          <View style={styles.scoreRow}>
            <View><Text style={styles.metric}>{assessment.score}/100</Text><Text style={styles.muted}>Fund-Score</Text></View>
            <View><Text style={styles.metric}>{Math.round(assessment.confidence * 100)}%</Text><Text style={styles.muted}>Konfidenz</Text></View>
            <View><Text style={styles.metric}>{assessment.comparable_count}</Text><Text style={styles.muted}>Verkaufspreise</Text></View>
          </View>
          <Text style={styles.itemTitle}>Bewertung · {assessment.valuation_status}</Text>
          <Text style={styles.bodyText}>Geschätzter Wiederverkauf: {money(assessment.resale_value_low_minor, assessment.currency)} – {money(assessment.resale_value_high_minor, assessment.currency)}</Text>
          <Text style={styles.bodyText}>Netto-Spanne vor weiteren unbekannten Kosten: {money(assessment.estimated_net_low_minor, assessment.currency)} – {money(assessment.estimated_net_high_minor, assessment.currency)}</Text>
          {assessment.findings.map((finding) => (
            <View key={finding.role} style={styles.finding}>
              <View style={styles.rowBetween}>
                <Text style={styles.findingTitle}>{roleLabels[finding.role] ?? finding.role}</Text>
                <Text style={styles.status}>{finding.status}</Text>
              </View>
              <Text style={styles.bodyText}>{finding.summary}</Text>
              <Text style={styles.muted}>Konfidenz: {Math.round(finding.confidence * 100)}%</Text>
            </View>
          ))}
          {assessment.conflicts.map((item, index) => <Text key={index} style={styles.warning}>• {item}</Text>)}
          {assessment.next_actions.map((item, index) => <Text key={index} style={styles.muted}>Nächster Schritt: {item}</Text>)}
        </>
      ) : isPolling ? (
        <View style={styles.progress}><ActivityIndicator color="#8DB5FF" /><Text style={styles.bodyText}>Spezialisten analysieren den Fund. Ergebnis wird automatisch aktualisiert.</Text></View>
      ) : task.status === "FAILED" ? <Text style={styles.error}>FAILED · Die Analyse ist fehlgeschlagen. Keine automatische fachliche Wiederholung wurde ausgelöst.</Text>
        : <Text style={styles.warning}>Noch kein Analyseergebnis vorhanden. Status und Fehlerprotokoll im Backend prüfen.</Text>}
      {note && <Text style={styles.warning}>{note}</Text>}
      {note && pollState !== "expired" && (
        <Pressable accessibilityRole="button" onPress={onRetry}><Text style={styles.link}>Status erneut prüfen</Text></Pressable>
      )}
      <Text style={styles.safetyNote}>Keine Echtheitsgarantie · keine Kauf-Freigabe · keine Verkäuferkontaktaufnahme.</Text>
    </Panel>
  );
}

export default function AutopilotDashboard() {
  const client = useMemo(
    () => (API_BASE_URL ? new ApiClient({ baseUrl: API_BASE_URL }) : null),
    [],
  );
  const pollersRef = useRef<Map<string, { stop: () => void }>>(new Map());
  const finishedRef = useRef<Set<string>>(new Set());

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [tab, setTab] = useState<"overview" | "finds" | "account">("overview");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [tasks, setTasks] = useState<Record<string, TreasureAnalysisTask>>({});
  const [pollStates, setPollStates] = useState<Record<string, PollingState>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopAllPollers = useCallback(() => {
    for (const poller of pollersRef.current.values()) poller.stop();
    pollersRef.current.clear();
  }, []);

  const resetToSignedOut = useCallback((message: string | null) => {
    stopAllPollers();
    finishedRef.current.clear();
    client?.session.clear();
    setSignedIn(false);
    setDeals([]);
    setImageUrls({});
    setSelectedId(null);
    setDetailId(null);
    setTab("overview");
    setTasks({});
    setPollStates({});
    setPassword("");
    setError(message);
  }, [client, stopAllPollers]);

  const handleError = useCallback((cause: unknown) => {
    if (cause instanceof ApiError && cause.kind === "session_expired") {
      resetToSignedOut("SITZUNG ABGELAUFEN · Bitte erneut anmelden.");
      return;
    }
    setError(errorText(cause));
  }, [resetToSignedOut]);

  const signIn = useCallback(async () => {
    if (!client) {
      setError("EXPO_PUBLIC_API_URL ist nicht gesetzt. Bitte die API-URL in der App-Build-Umgebung konfigurieren.");
      return;
    }
    setBusy(true); setError(null);
    try {
      await client.login(email, password);
      setPassword("");
      setSignedIn(true);
      setDeals(await client.listDeals({ limit: 50 }));
    } catch (cause) {
      client.session.clear();
      setSignedIn(false);
      setError(errorText(cause));
    } finally { setBusy(false); }
  }, [client, email, password]);

  const loadDeals = useCallback(async () => {
    if (!client) return;
    try {
      setDeals(await client.listDeals({ limit: 50 }));
      setError(null);
    } catch (cause) { handleError(cause); }
  }, [client, handleError]);

  const signOut = useCallback(() => {
    void client?.logout();
    resetToSignedOut(null);
  }, [client, resetToSignedOut]);

  const startAnalysis = useCallback(async (deal: Deal) => {
    if (!client || isPollableTaskStatus(tasks[deal.id]?.status ?? "")) return;
    const imageUrl = (imageUrls[deal.id] ?? "").trim();
    if (!/^https:\/\//i.test(imageUrl)) {
      setError("Bitte eine HTTPS-Bildadresse eintragen. Die Bilddomain muss serverseitig freigegeben sein.");
      return;
    }
    setBusy(true); setError(null);
    try {
      const task = await client.startTreasureAnalysis(deal.id, imageUrl);
      setTasks((current) => ({ ...current, [deal.id]: { taskId: task.taskId, status: task.status } }));
      setPollStates((current) => ({ ...current, [deal.id]: "loading" }));
    } catch (cause) {
      handleError(cause);
    } finally { setBusy(false); }
  }, [client, imageUrls, tasks, handleError]);

  const retryPolling = useCallback((dealId: string) => {
    const task = tasks[dealId];
    if (!task) return;
    finishedRef.current.delete(task.taskId);
    setError(null);
    // A fresh object identity re-runs the polling effect below.
    setTasks((current) => ({ ...current, [dealId]: { ...task } }));
  }, [tasks]);

  // One poller per task id. The layer owns backoff, 429 and session expiry.
  useEffect(() => {
    if (!client || !signedIn) return;
    for (const [dealId, task] of Object.entries(tasks)) {
      if (!isPollableTaskStatus(task.status)) continue;
      if (finishedRef.current.has(task.taskId)) continue;
      if (pollersRef.current.has(task.taskId)) continue;

      const handle = pollTaskStatus({
        client,
        taskId: task.taskId,
        onSnapshot: (snapshot: PollSnapshot) => {
          setPollStates((current) => ({ ...current, [dealId]: snapshot.state }));
          const next = snapshot.task;
          if (next) {
            setTasks((current) => (
              current[dealId]?.taskId === next.taskId ? { ...current, [dealId]: next } : current
            ));
          }
        },
      });
      pollersRef.current.set(task.taskId, handle);
      void handle.promise.then((final) => {
        if (pollersRef.current.get(task.taskId) !== handle) return;
        pollersRef.current.delete(task.taskId);
        finishedRef.current.add(task.taskId);
        setPollStates((current) => ({ ...current, [dealId]: final.state }));
        if (final.state === "expired") {
          resetToSignedOut("SITZUNG ABGELAUFEN · Bitte erneut anmelden.");
        } else if (final.state === "error" && final.error) {
          setError(errorText(final.error));
        }
      });
    }
  }, [client, signedIn, tasks, resetToSignedOut]);

  useEffect(() => () => stopAllPollers(), [stopAllPollers]);

  const selected = deals.find((deal) => deal.id === selectedId) ?? deals[0];
  const detail = deals.find((deal) => deal.id === detailId);
  const active = deals.filter(({ id }) => {
    const task = tasks[id];
    return task && isPollableTaskStatus(task.status) && cockpitStatus(task.status, pollStates[id]).tone === "active";
  }).length;
  const tabs = [
    { id: "overview", label: "Übersicht" },
    { id: "finds", label: "Funde" },
    { id: "account", label: "Konto" },
  ] as const;
  const selectTab = (next: (typeof tabs)[number]["id"]) => {
    setDetailId(null);
    if (next === "overview" && !deals.slice(0, 3).some((deal) => deal.id === selectedId)) setSelectedId(null);
    setTab(next);
  };
  const displayPrice = (value: string, currency: string) => {
    const minor = /^\d+$/.test(value) ? Number(value) : NaN;
    return Number.isSafeInteger(minor) && /^[A-Z]{3}$/.test(currency)
      ? money(minor, currency)
      : "Nicht verfügbar";
  };
  const openFund = (deal: Deal) => {
    setSelectedId(deal.id);
    setDetailId(deal.id);
    setError(null);
  };
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView key={detail ? `fund-${detail.id}` : tab} keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.container}>
        <View style={styles.brand}>
          <Image source={require("./assets/cockpit-mark.jpg")} style={styles.mark} accessible={false} />
          <Text style={styles.brandText}>Vision</Text>
        </View>
        <Text style={styles.intro}>Produktbild-Analyse & Wiederverkaufs-Recherche</Text>
        <Image source={require("./assets/cockpit-horizon.jpg")} style={styles.horizon}
          resizeMode="stretch" accessible={false} />
        {error && !detail && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

        {!signedIn ? (
          <>
            <Text accessibilityRole="header" style={styles.heading}>Vision <Text style={styles.accent}>Cockpit</Text></Text>
            <Panel>
              <Text style={styles.panelTitle}>Anmelden</Text>
              <Text style={styles.bodyText}>Öffne deine Produktfunde und die Berichte der sechs Spezialisten.</Text>
              {!client && <Text style={styles.warning}>Kein API-Server für diesen Build konfiguriert.</Text>}
              <TextInput value={email} onChangeText={setEmail} placeholder="E-Mail" accessibilityLabel="E-Mail"
                placeholderTextColor="#A0AEC0" autoCapitalize="none" autoComplete="email" keyboardType="email-address" style={styles.input} />
              <TextInput value={password} onChangeText={setPassword} placeholder="Passwort" accessibilityLabel="Passwort"
                placeholderTextColor="#A0AEC0" secureTextEntry autoComplete="current-password" style={styles.input} />
              <ActionButton title={busy ? "Anmeldung läuft …" : "Sicher anmelden"} onPress={() => void signIn()} disabled={busy || !client} />
            </Panel>
          </>
        ) : detail ? (
          <>
            <Pressable accessibilityRole="button" onPress={() => {setDetailId(null); setError(null);}}
              style={styles.touch}><Text style={styles.link}>Zurück zur Fundliste</Text></Pressable>
            <Text accessibilityRole="header" style={styles.heading}>{detail.title}</Text>
            <Panel>
              <Text style={styles.muted}>{detail.simulated ? "Demo" : "Provider"} · {detail.reviewStatus}</Text>
              <Text style={styles.bodyText}>Angebot: {displayPrice(detail.purchasePriceMinor, detail.currency)}</Text>
              <Text style={styles.bodyText}>Gesamtkosten: {displayPrice(detail.totalCostCents, detail.currency)}</Text>
              <Text style={styles.muted}>{detail.riskPassed ? "Regelprüfung bestanden" : "Risikoprüfung offen"}{detail.riskReasons.length ? ` · ${detail.riskReasons.join(", ")}` : ""}</Text>
              <TextInput value={imageUrls[detail.id] ?? ""} onChangeText={(value) => setImageUrls((current) => ({ ...current, [detail.id]: value }))}
                accessibilityLabel="HTTPS-Bildadresse des Produkts" placeholder="HTTPS-Bildadresse des Produkts"
                placeholderTextColor="#A0AEC0" autoCapitalize="none" keyboardType="url" autoCorrect={false} style={styles.input} />
              {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <ActionButton title={busy ? "Bitte warten …" : "Analyse starten"} onPress={() => void startAnalysis(detail)}
                disabled={busy || isPollableTaskStatus(tasks[detail.id]?.status ?? "")} />
            </Panel>
            {!!tasks[detail.id] && <TaskResult task={tasks[detail.id]!}
              pollState={pollStates[detail.id]} onRetry={() => retryPolling(detail.id)} />}
          </>
        ) : tab === "account" ? (
          <>
            <Text accessibilityRole="header" style={styles.heading}>Konto</Text>
            <Panel>
              <Text style={styles.panelTitle}>Angemeldet</Text>
              <Text style={styles.bodyText}>{email}</Text>
              <ActionButton title="Abmelden" onPress={signOut} disabled={busy} />
            </Panel>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={styles.heading}>{tab === "overview" ? <>Vision <Text style={styles.accent}>Cockpit</Text></> : "Funde"}</Text>
            <Text style={styles.intro}>{tab === "overview" ? "Deine Funde auf einen Blick. Wähle einen Kandidaten für die Bildanalyse." : "Alle geladenen Produktkandidaten mit ihrem letzten Analysestatus."}</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.section}>{deals.length} Funde · {active} aktiv</Text>
              <Pressable accessibilityRole="button" style={styles.touch} onPress={() => void loadDeals()}><Text style={styles.link}>Aktualisieren</Text></Pressable>
            </View>
            {deals.length === 0 && <Panel><Text style={styles.bodyText}>Keine Produktkandidaten gefunden. Erfasse zuerst Produkte über eine angeschlossene Datenquelle.</Text></Panel>}
            {(tab === "overview" ? deals.slice(0, 3) : deals).map((deal, index) => {
              const chosen = deal.id === selected?.id;
              const status = cockpitStatus(tasks[deal.id]?.status, pollStates[deal.id]);
              return (
                <Pressable key={deal.id} accessibilityRole="button" accessibilityState={{ selected: chosen }}
                  accessibilityLabel={`${deal.title}, ${status.label}`}
                  onPress={() => setSelectedId(deal.id)}
                  style={({ pressed }) => [styles.fundRow, chosen && styles.fundSelected, pressed && styles.buttonMuted]}>
                  <View style={styles.fundIndex} accessible={false}><Text style={styles.number}>{String(index + 1).padStart(2, "0")}</Text></View>
                  <View style={styles.fundInfo}>
                    <Text style={styles.itemTitle} numberOfLines={2}>{deal.title}</Text>
                    <Text style={styles.muted} numberOfLines={2}>{deal.simulated ? "Demo" : "Provider"} · {displayPrice(deal.purchasePriceMinor, deal.currency)}</Text>
                    <Text style={[styles.chip, tones[status.tone]]}>{status.label}</Text>
                  </View>
                </Pressable>
              );
            })}
            {tab === "overview" && deals.length > 3 && <Pressable accessibilityRole="button" style={styles.touch} onPress={() => selectTab("finds")}><Text style={styles.link}>Alle Funde anzeigen</Text></Pressable>}
            {!!selected && (tab === "finds" || deals.slice(0, 3).some((deal) => deal.id === selected.id)) &&
              <ActionButton title={tasks[selected.id] ? "Analyse öffnen" : "Fund analysieren"} onPress={() => openFund(selected)} />}
          </>
        )}
        <Text style={styles.footer}>Verkaufspreise nur mit belastbaren Vergleichsdaten. Keine Echtheitszertifizierung oder Kaufempfehlung.</Text>
      </ScrollView>
      {signedIn && (
        <View accessibilityRole="tablist" style={styles.navigation}>
          {tabs.map((item) => (
            <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: tab === item.id }}
              style={[styles.navItem, tab === item.id && styles.navActive]} onPress={() => selectTab(item.id)}>
              <Text style={[styles.navLabel, tab === item.id && styles.accent]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}

const tones = StyleSheet.create({
  ready: { color: "#062A20", backgroundColor: "#6BF4BD" },
  active: { color: "#302000", backgroundColor: "#FFD677" },
  neutral: { color: "#E2ECFA", backgroundColor: "#30465A" },
  warning: { color: "#FFE1E3", backgroundColor: "#612F41" },
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#071426" },
  container: { padding: 18, gap: 12, paddingBottom: 24 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  mark: { width: 48, height: 41 },
  brandText: { color: "#F5FAFF", fontSize: 33, fontWeight: "900" },
  horizon: { width: "100%", height: 39, borderRadius: 10 },
  heading: { color: "#F3F8FF", fontSize: 34, fontWeight: "900" },
  accent: { color: "#72F5C1" },
  intro: { color: "#C2D3E5", fontSize: 15, lineHeight: 21 },
  touch: { minHeight: 48, justifyContent: "center" },
  fundRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderWidth: 1, borderColor: "#25445D", backgroundColor: "#0D2338", borderRadius: 16 },
  fundSelected: { borderWidth: 2, borderColor: "#6BF4BD", padding: 11, backgroundColor: "#10313E", elevation: 3 },
  fundIndex: { width: 52, height: 52, borderRadius: 12, backgroundColor: "#193A50", alignItems: "center", justifyContent: "center" },
  number: { color: "#A5EAD4", fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"] },
  fundInfo: { flex: 1, gap: 4, alignItems: "flex-start" },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, overflow: "hidden", fontSize: 12, fontWeight: "800" },
  navigation: { flexDirection: "row", backgroundColor: "#0C2035", borderTopColor: "#25445D", borderTopWidth: 1 },
  navItem: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", padding: 5, borderBottomWidth: 3, borderBottomColor: "transparent" },
  navActive: { borderBottomColor: "#6BF4BD" },
  navLabel: { color: "#CEDBED", fontSize: 14, fontWeight: "700", textAlign: "center" },
  section: { color: "#E8EEFC", fontSize: 18, fontWeight: "800" },
  panel: { backgroundColor: "#14243B", borderColor: "#294263", borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  subPanel: { backgroundColor: "#0B1B2D", borderRadius: 10, padding: 10, gap: 4 },
  panelTitle: { color: "#F4F7FF", fontSize: 15, fontWeight: "800" },
  itemTitle: { color: "#EDF2FF", fontSize: 15, fontWeight: "800" },
  bodyText: { color: "#C8D7E8", fontSize: 14, lineHeight: 20 },
  muted: { color: "#A8BED4", fontSize: 13, lineHeight: 18 },
  input: { backgroundColor: "#0B1B2D", borderWidth: 1, borderColor: "#37536F", borderRadius: 9, padding: 12, color: "#F3F6FF", fontSize: 13 },
  button: { backgroundColor: "#6BF4BD", minHeight: 54, padding: 12, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  buttonMuted: { opacity: 0.55 },
  buttonText: { color: "#082334", fontWeight: "900", fontSize: 17, textAlign: "center" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 },
  link: { color: "#91B7FF", fontSize: 12, fontWeight: "800" },
  status: { color: "#77DDCF", fontSize: 10, fontWeight: "800" },
  scoreRow: { flexDirection: "row", justifyContent: "space-around", paddingVertical: 8 },
  metric: { color: "#81E8D8", fontSize: 20, fontWeight: "900" },
  finding: { borderTopWidth: 1, borderTopColor: "#31506A", paddingTop: 8, gap: 4 },
  findingTitle: { color: "#E5ECFB", fontSize: 12, fontWeight: "800", flex: 1 },
  warning: { color: "#F0C178", fontSize: 11, lineHeight: 16 },
  progress: { flexDirection: "row", alignItems: "center", gap: 10 },
  safetyNote: { color: "#E2B96E", fontSize: 10, lineHeight: 15 },
  error: { color: "#FF9E9E", backgroundColor: "#351C23", borderRadius: 9, padding: 10, fontSize: 12 },
  footer: { color: "#6E7E99", fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 14 },
});
