"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { signIn, useSession } from "next-auth/react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type TermRow = { term: string; count: number };

type SentimentRow = {
  weekStart: string;
  weekLabel: string;
  positive: number;
  curious: number;
  struggling: number;
};

interface BodhiChatPayload {
  ok: boolean;
  dbConfigured: boolean;
  communityTerms: TermRow[];
  personalTerms: TermRow[] | null;
  sentimentTimeline: SentimentRow[];
  unclassifiedSessionCount: number;
  classifiedSessionCount: number;
  communitySessionSampleSize: number;
  personalSessionSampleSize: number;
  /** When signed in, community stats exclude your sessions so the left column is truly other people. */
  communityExcludesYou?: boolean;
  canClassify: boolean;
  signedIn: boolean;
  error?: string;
}

/** Gold-toned palette from pale straw to deep amber — all shades stay on-theme. */
const DONUT_COLORS = [
  "#C8A96E", // primary gold
  "#E2CC90", // light straw
  "#A08050", // dark gold
  "#D4B87A", // warm mid-gold
  "#8A6E3A", // deep amber
  "#DEC87C", // bright gold
  "#B89060", // tan gold
  "#F0DDA0", // pale cream-gold
  "#967040", // rich amber
  "#CAB482", // soft gold
];

function percentage(value: number, total: number) {
  if (!total) return 0;
  return Math.round((value / total) * 1000) / 10;
}

function capitalize(s: string) {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Short axis labels for grouped topic columns (full phrase still shown in tooltip). */
function shortenTopicLabel(raw: string): string {
  let s = raw.trim().replace(/\s+/g, " ");
  s = s
    .replace(/\s+on the path$/i, "")
    .replace(/\s+&\s+mindfulness$/i, "")
    .replace(/\s+mindfulness$/i, "")
    .trim();
  const words = s.split(/\s+/).filter(Boolean);
  let out = words.slice(0, 4).join(" ");
  if (out.length > 28) {
    out = out.slice(0, 26).trimEnd();
    const lastSpace = out.lastIndexOf(" ");
    if (lastSpace > 10) out = out.slice(0, lastSpace);
    out += "…";
  }
  if (!out) return raw.length > 24 ? `${raw.slice(0, 22)}…` : raw;
  return capitalize(out);
}

type TopicMixRow = {
  key: string;
  label: string;
  fullTerm: string;
  others: number;
  you: number;
};

function buildTopicMixRows(
  communityTerms: TermRow[],
  personalTerms: TermRow[] | null,
  communityTotal: number,
  personalTotal: number
): TopicMixRow[] {
  const keys = new Set<string>();
  communityTerms.forEach((t) => keys.add(t.term));
  personalTerms?.forEach((t) => keys.add(t.term));

  const communityMap = new Map(communityTerms.map((t) => [t.term, t.count]));
  const personalMap = new Map((personalTerms ?? []).map((t) => [t.term, t.count]));

  const labelUsage = new Map<string, number>();
  const rows: TopicMixRow[] = Array.from(keys).map((term) => {
    const base = shortenTopicLabel(term);
    const u = (labelUsage.get(base) ?? 0) + 1;
    labelUsage.set(base, u);
    const label = u === 1 ? base : `${base} (${u})`;
    return {
      key: term,
      label,
      fullTerm: term,
      others: percentage(communityMap.get(term) ?? 0, communityTotal),
      you: percentage(personalMap.get(term) ?? 0, personalTotal),
    };
  });

  rows.sort(
    (a, b) =>
      Math.max(b.others, b.you) - Math.max(a.others, a.you) ||
      b.others + b.you - (a.others + a.you)
  );
  return rows;
}

/** Mention counts (not %) for “What people ask most” — same union + labels as topic mix. */
type AskMostRow = {
  key: string;
  label: string;
  fullTerm: string;
  others: number;
  you: number;
};

function buildAskMostRows(
  communityTerms: TermRow[],
  personalTerms: TermRow[] | null
): AskMostRow[] {
  const keys = new Set<string>();
  communityTerms.forEach((t) => keys.add(t.term));
  personalTerms?.forEach((t) => keys.add(t.term));

  const communityMap = new Map(communityTerms.map((t) => [t.term, t.count]));
  const personalMap = new Map((personalTerms ?? []).map((t) => [t.term, t.count]));

  const labelUsage = new Map<string, number>();
  const rows: AskMostRow[] = Array.from(keys).map((term) => {
    const base = shortenTopicLabel(term);
    const u = (labelUsage.get(base) ?? 0) + 1;
    labelUsage.set(base, u);
    const label = u === 1 ? base : `${base} (${u})`;
    return {
      key: term,
      label,
      fullTerm: term,
      others: communityMap.get(term) ?? 0,
      you: personalMap.get(term) ?? 0,
    };
  });

  rows.sort(
    (a, b) =>
      Math.max(b.others, b.you) - Math.max(a.others, a.you) ||
      b.others + b.you - (a.others + a.you)
  );
  return rows;
}

/** Grouped “ask most” bars: Others vs You */
const ASK_OTHERS_YELLOW = "#F5D547";
const ASK_YOU_GREY = "#9CA3AF";

export default function BodhiChatInsights() {
  const { status } = useSession();
  const [data, setData] = useState<BodhiChatPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [classifyBusy, setClassifyBusy] = useState(false);
  const [classifyMessage, setClassifyMessage] = useState<string | null>(null);
  const autoClassifyDone = useRef(false);

  const load = useCallback(async (): Promise<BodhiChatPayload | null> => {
    setLoadError(null);
    try {
      const res = await fetch("/api/insights/bodhi-chat", { cache: "no-store" });
      const json = (await res.json()) as BodhiChatPayload;
      setData(json);
      if (!res.ok || json.ok === false) {
        setLoadError(json.error ?? "Could not load community data.");
      }
      return json;
    } catch {
      setLoadError("Could not reach the server.");
      setData(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const json = await load();
      // Auto-classify any pending sessions so the chart always reflects the
      // latest conversations without requiring a manual button click.
      if (
        !autoClassifyDone.current &&
        json?.ok &&
        json.signedIn &&
        json.canClassify &&
        json.unclassifiedSessionCount > 0
      ) {
        autoClassifyDone.current = true;
        setClassifyBusy(true);
        setClassifyMessage("Updating chart with your latest conversations…");
        try {
          const res = await fetch("/api/insights/bodhi-chat/classify", { method: "POST" });
          const result = (await res.json()) as { ok?: boolean; classified?: number; error?: string };
          if (res.ok && result.classified) {
            await load();
            setClassifyMessage(null);
          } else {
            setClassifyMessage(null);
          }
        } catch {
          setClassifyMessage(null);
        } finally {
          setClassifyBusy(false);
        }
      }
    })();
  }, [load]);

  const runClassify = async () => {
    if (status !== "authenticated") {
      void signIn("google");
      return;
    }
    setClassifyBusy(true);
    setClassifyMessage(null);
    try {
      const res = await fetch("/api/insights/bodhi-chat/classify", {
        method: "POST",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        classified?: number;
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        setClassifyMessage(json.error ?? "Classification failed.");
      } else {
        setClassifyMessage(
          json.classified != null && json.classified > 0
            ? `Labeled ${json.classified} conversation(s). Chart updated.`
            : "All conversations are already labeled — chart is up to date."
        );
        await load();
      }
    } catch {
      setClassifyMessage("Network error while classifying.");
    } finally {
      setClassifyBusy(false);
    }
  };

  const communityTotal =
    data?.communityTerms?.reduce((s, r) => s + r.count, 0) ?? 0;
  const personalTotal =
    data?.personalTerms?.reduce((s, r) => s + r.count, 0) ?? 0;

  const topicMixRows = useMemo(() => {
    if (!data?.communityTerms) return [];
    return buildTopicMixRows(
      data.communityTerms,
      data.personalTerms,
      communityTotal,
      personalTotal
    );
  }, [data, communityTotal, personalTotal]);

  const showPersonalTopicBars =
    status === "authenticated" && data?.personalTerms != null;

  const askMostRows = useMemo(() => {
    if (!data?.communityTerms) return [];
    return buildAskMostRows(data.communityTerms, data.personalTerms);
  }, [data]);

  const [askMostTap, setAskMostTap] = useState<{
    fullTerm: string;
    series: "others" | "you";
    count: number;
  } | null>(null);

  useEffect(() => {
    setAskMostTap(null);
  }, [data]);

  return (
    <section className="mb-6 space-y-5">
      {/* ── Intro ── */}
      <div
        className="rounded-[14px] px-6 py-6"
        style={{ backgroundColor: "#242424", border: "1px solid #333333" }}
      >
        <h2 className="font-display text-[1.55rem] mb-2" style={{ color: "#C8A96E" }}>
          Bodhi Community
        </h2>
        <p className="text-[0.95rem] leading-[1.75]" style={{ color: "#D4CFC7" }}>
          Signals from Bodhi&apos;s own conversations (not Reddit): curated themes and short
          phrases from user messages, optional Claude mood trends, and a personal column when
          you&apos;re signed in.
        </p>
      </div>

      {/* ── Loading ── */}
      {isLoading && (
        <div
          className="rounded-[14px] px-5 py-4 text-center animate-pulse"
          style={{
            backgroundColor: "#242424",
            border: "1px solid #323232",
            color: "#8F8A81",
            fontSize: "0.9rem",
          }}
        >
          Loading community data…
        </div>
      )}

      {/* ── Error ── */}
      {loadError && !isLoading && (
        <div
          className="rounded-[12px] px-4 py-3"
          style={{
            backgroundColor: "rgba(232, 160, 160, 0.08)",
            border: "1px solid rgba(232, 160, 160, 0.3)",
            color: "#E8A0A0",
            fontSize: "0.85rem",
          }}
        >
          {loadError}
        </div>
      )}

      {data && !data.dbConfigured && (
        <p style={{ color: "#8F8A81", fontSize: "0.88rem" }}>
          Database is not configured, so live community data is unavailable.
        </p>
      )}

      {data && data.dbConfigured && (
        <>
          {/* ═══════════ 1. KEY INSIGHTS SUMMARY CARDS ═══════════ */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: "Sessions Analyzed",
                value:
                  data.communitySessionSampleSize +
                  (data.personalSessionSampleSize || 0),
              },
              { label: "Topics Tracked", value: data.communityTerms.length },
              { label: "Mood Labeled", value: data.classifiedSessionCount },
              { label: "Awaiting Analysis", value: data.unclassifiedSessionCount },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl px-4 py-4 text-center"
                style={{
                  backgroundColor: "#1E1E1E",
                  border: "1px solid #2A2A2A",
                }}
              >
                <p
                  className="text-2xl font-semibold mb-1"
                  style={{ color: "#C8A96E" }}
                >
                  {card.value}
                </p>
                <p className="text-xs" style={{ color: "#8F8A81" }}>
                  {card.label}
                </p>
              </div>
            ))}
          </div>

          {/* ═══════════ 2. TOPIC MIX — GROUPED COLUMNS ═══════════ */}
          <div
            className="rounded-[14px] p-5"
            style={{ backgroundColor: "#242424", border: "1px solid #323232" }}
          >
            <h3
              className="font-display text-[1.35rem] mb-1"
              style={{ color: "#F0EDE6" }}
            >
              Topic mix: others vs you
            </h3>
            <p className="mb-3 text-[0.82rem]" style={{ color: "#8F8A81" }}>
              Share of each side&apos;s sample by theme — shorter labels on the
              axis; hover for the full phrase. Each topic has two columns when
              you&apos;re signed in so you can compare at a glance.
            </p>

            <div
              className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-3 text-[0.76rem]"
              style={{ color: "#6E6A62" }}
            >
              <span>
                {data.communityExcludesYou ? "Other practitioners" : "Community"}{" "}
                sample: up to {data.communitySessionSampleSize ?? "—"} sessions
              </span>
              {status === "authenticated" && (
                <span>
                  Your sample: {data.personalSessionSampleSize ?? "—"} recent
                  sessions
                </span>
              )}
            </div>

            {topicMixRows.length === 0 ? (
              <p style={{ color: "#A8A49C", fontSize: "0.88rem" }}>
                No topic data in this sample yet.
              </p>
            ) : (
              <div className="overflow-x-auto pb-1 -mx-1 px-1">
                <div
                  style={{
                    minWidth: Math.max(380, topicMixRows.length * 56),
                    height: 340,
                  }}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={topicMixRows}
                      margin={{ top: 8, right: 12, left: 4, bottom: 72 }}
                      barCategoryGap="16%"
                    >
                      <CartesianGrid
                        stroke="#2A2A2A"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "#C4BDB2", fontSize: 10 }}
                        tickLine={{ stroke: "#3A3A3A" }}
                        axisLine={{ stroke: "#3A3A3A" }}
                        angle={-38}
                        textAnchor="end"
                        height={78}
                        interval={0}
                      />
                      <YAxis
                        tick={{ fill: "#8F8A81", fontSize: 11 }}
                        tickFormatter={(v) => `${v}%`}
                        domain={[0, "auto"]}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload as TopicMixRow;
                          return (
                            <div
                              style={{
                                backgroundColor: "#1C1C1C",
                                border: "1px solid #3A3020",
                                borderRadius: 8,
                                padding: "10px 12px",
                                color: "#E8E1D6",
                                fontSize: 12,
                                maxWidth: 320,
                              }}
                            >
                              <p
                                style={{
                                  fontWeight: 600,
                                  marginBottom: 8,
                                  color: "#E8D5A8",
                                }}
                              >
                                {capitalize(row.fullTerm)}
                              </p>
                              {payload.map((p) => (
                                <div
                                  key={String(p.dataKey)}
                                  style={{ marginTop: 4 }}
                                >
                                  <span style={{ color: "#A8A49C" }}>
                                    {p.name}:{" "}
                                  </span>
                                  <span style={{ fontWeight: 600 }}>
                                    {typeof p.value === "number" ? p.value : 0}%
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        }}
                      />
                      <Legend
                        wrapperStyle={{ color: "#A8A49C", fontSize: 12 }}
                        verticalAlign="top"
                        align="right"
                      />
                      <Bar
                        dataKey="others"
                        name={
                          data.communityExcludesYou
                            ? "Other practitioners"
                            : "All users"
                        }
                        fill={DONUT_COLORS[0]}
                        radius={[3, 3, 0, 0]}
                        maxBarSize={36}
                      />
                      {showPersonalTopicBars && (
                        <Bar
                          dataKey="you"
                          name="You"
                          fill={DONUT_COLORS[1]}
                          radius={[3, 3, 0, 0]}
                          maxBarSize={36}
                        />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {status !== "authenticated" && (
              <p
                className="mt-4"
                style={{
                  color: "#A8A49C",
                  fontSize: "0.86rem",
                  lineHeight: 1.6,
                }}
              >
                <button
                  type="button"
                  onClick={() => void signIn("google")}
                  className="underline font-semibold"
                  style={{ color: "#C8A96E" }}
                >
                  Sign in with Google
                </button>{" "}
                to add your column beside other practitioners.
              </p>
            )}

            {status === "authenticated" &&
              data.personalTerms &&
              data.personalTerms.length === 0 && (
                <p
                  className="mt-3 text-[0.82rem]"
                  style={{ color: "#8F8A81" }}
                >
                  No conversations in your sample yet. Start a{" "}
                  <Link
                    href="/chat"
                    className="underline"
                    style={{ color: "#C8A96E" }}
                  >
                    conversation
                  </Link>{" "}
                  and check back — your column will fill in here.
                </p>
              )}
          </div>

          {/* ═══════════ 3. WHAT PEOPLE ASK MOST — GROUPED COLUMNS ═══════════ */}
          <div
            className="rounded-[14px] p-5"
            style={{ backgroundColor: "#242424", border: "1px solid #323232" }}
          >
            <h3
              className="font-display text-[1.35rem] mb-1"
              style={{ color: "#F0EDE6" }}
            >
              What people ask most
            </h3>
            <p className="mb-2 text-[0.82rem]" style={{ color: "#8F8A81" }}>
              {data.communityExcludesYou
                ? `Themes from other practitioners vs your sessions (counts per theme in each sample). Others excluded when comparing — sample up to ${data.communitySessionSampleSize || "—"} sessions for others.`
                : `Themes from community sessions vs yours when signed in (mention counts). Sample up to ${data.communitySessionSampleSize || "—"} recent sessions. Sign in for the grey column.`}
            </p>
            <p className="mb-3 text-[0.76rem]" style={{ color: "#6E6A62" }}>
              Short labels on the axis — hover for detail. Click a yellow or grey bar to
              lock the exact mention count below.
            </p>
            {askMostRows.length === 0 ? (
              <p style={{ color: "#A8A49C", fontSize: "0.88rem" }}>
                {data.communityExcludesYou &&
                (data.communitySessionSampleSize ?? 0) === 0
                  ? "No conversations from other accounts in this sample yet. When someone else uses Bodhi, their themes will appear here — your column still reflects only you."
                  : "No on-topic user messages in the sample yet. As people converse with Bodhi, recurring themes will appear here."}
              </p>
            ) : (
              <>
                <div className="overflow-x-auto pb-1 -mx-1 px-1">
                  <div
                    style={{
                      minWidth: Math.max(380, askMostRows.length * 56),
                      height: 340,
                    }}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={askMostRows}
                        margin={{ top: 36, right: 12, left: 4, bottom: 72 }}
                        barCategoryGap="16%"
                      >
                        <CartesianGrid
                          stroke="#2A2A2A"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: "#C4BDB2", fontSize: 10 }}
                          tickLine={{ stroke: "#3A3A3A" }}
                          axisLine={{ stroke: "#3A3A3A" }}
                          angle={-38}
                          textAnchor="end"
                          height={78}
                          interval={0}
                        />
                        <YAxis
                          tick={{ fill: "#8F8A81", fontSize: 11 }}
                          allowDecimals={false}
                          domain={[0, "auto"]}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const row = payload[0].payload as AskMostRow;
                            return (
                              <div
                                style={{
                                  backgroundColor: "#1C1C1C",
                                  border: "1px solid #333",
                                  borderRadius: 8,
                                  padding: "10px 12px",
                                  color: "#E8E1D6",
                                  fontSize: 12,
                                  maxWidth: 320,
                                }}
                              >
                                <p
                                  style={{
                                    fontWeight: 600,
                                    marginBottom: 8,
                                    color: "#E8D5A8",
                                  }}
                                >
                                  {capitalize(row.fullTerm)}
                                </p>
                                <div style={{ marginTop: 4 }}>
                                  <span style={{ color: ASK_OTHERS_YELLOW }}>
                                    Others:{" "}
                                  </span>
                                  <strong>{row.others}</strong> mention
                                  {row.others === 1 ? "" : "s"}
                                </div>
                                <div style={{ marginTop: 4 }}>
                                  <span style={{ color: ASK_YOU_GREY }}>You: </span>
                                  <strong>{row.you}</strong> mention
                                  {row.you === 1 ? "" : "s"}
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Legend
                          wrapperStyle={{ color: "#A8A49C", fontSize: 12 }}
                          verticalAlign="top"
                          align="right"
                        />
                        <Bar
                          dataKey="others"
                          name={
                            data.communityExcludesYou
                              ? "Others"
                              : "Community"
                          }
                          fill={ASK_OTHERS_YELLOW}
                          radius={[3, 3, 0, 0]}
                          maxBarSize={36}
                          cursor="pointer"
                          onClick={(item) => {
                            const row = item.payload as AskMostRow | undefined;
                            if (!row) return;
                            setAskMostTap({
                              fullTerm: row.fullTerm,
                              series: "others",
                              count: row.others,
                            });
                          }}
                        />
                        {showPersonalTopicBars && (
                          <Bar
                            dataKey="you"
                            name="You"
                            fill={ASK_YOU_GREY}
                            radius={[3, 3, 0, 0]}
                            maxBarSize={36}
                            cursor="pointer"
                            onClick={(item) => {
                              const row = item.payload as AskMostRow | undefined;
                              if (!row) return;
                              setAskMostTap({
                                fullTerm: row.fullTerm,
                                series: "you",
                                count: row.you,
                              });
                            }}
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                {askMostTap && (
                  <div
                    className="mt-4 rounded-[10px] px-4 py-3"
                    style={{
                      backgroundColor: "#202020",
                      border: "1px solid #3A3A3A",
                    }}
                  >
                    <p
                      className="text-[0.88rem] leading-relaxed"
                      style={{ color: "#D4CFC7" }}
                    >
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            askMostTap.series === "others"
                              ? ASK_OTHERS_YELLOW
                              : ASK_YOU_GREY,
                        }}
                      >
                        {askMostTap.series === "others"
                          ? data.communityExcludesYou
                            ? "Others"
                            : "Community"
                          : "You"}
                      </span>
                      {": "}
                      <strong style={{ color: "#F0EDE6" }}>{askMostTap.count}</strong>{" "}
                      mention{askMostTap.count === 1 ? "" : "s"} for{" "}
                      <span style={{ color: "#C8A96E" }}>
                        {capitalize(askMostTap.fullTerm)}
                      </span>
                    </p>
                  </div>
                )}
                {status !== "authenticated" && (
                  <p
                    className="mt-3"
                    style={{
                      color: "#A8A49C",
                      fontSize: "0.82rem",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => void signIn("google")}
                      className="underline font-semibold"
                      style={{ color: "#C8A96E" }}
                    >
                      Sign in
                    </button>{" "}
                    to compare your mention counts (grey) next to others (yellow).
                  </p>
                )}
              </>
            )}
          </div>

          {/* ═══════════ 4. SENTIMENT OVER TIME — LINE CHART (unchanged) ═══════════ */}
          <div
            className="rounded-[14px] p-5"
            style={{ backgroundColor: "#242424", border: "1px solid #323232" }}
          >
            <h3
              className="font-display text-[1.35rem] mb-1"
              style={{ color: "#F0EDE6" }}
            >
              Sentiment over time
            </h3>
            <p
              className="mb-4 text-[0.82rem] leading-relaxed"
              style={{ color: "#8F8A81" }}
            >
              Each line counts sessions labeled{" "}
              <span style={{ color: "#9BC99B" }}>positive</span>,{" "}
              <span style={{ color: "#8FB8D4" }}>curious</span>, or{" "}
              <span style={{ color: "#D49B9B" }}>struggling</span> (Claude), grouped
              by the day the session last updated. Labels are stored on the session so
              the chart stays fast after the first pass.
            </p>

            {data.sentimentTimeline.length === 0 ? (
              <p
                className="mb-3"
                style={{ color: "#A8A49C", fontSize: "0.88rem" }}
              >
                No labeled conversations yet. When you&apos;re signed in, you can run
                a small batch analysis (up to 10 sessions per click) to seed the chart.
              </p>
            ) : (
              <div className="w-full" style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.sentimentTimeline}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#2A2A2A" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="weekStart"
                      tick={{ fill: "#8F8A81", fontSize: 11 }}
                      tickFormatter={(v: string) => {
                        const row = data.sentimentTimeline.find(
                          (r) => r.weekStart === v
                        );
                        return row?.weekLabel ?? v;
                      }}
                    />
                    <YAxis
                      tick={{ fill: "#8F8A81", fontSize: 11 }}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#1C1C1C",
                        border: "1px solid #333",
                        borderRadius: 8,
                        color: "#E8E1D6",
                        fontSize: 12,
                      }}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as
                          | SentimentRow
                          | undefined;
                        return row?.weekLabel ?? "";
                      }}
                    />
                    <Legend
                      wrapperStyle={{ color: "#A8A49C", fontSize: 12 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="positive"
                      name="Positive"
                      stroke="#7CB97C"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="curious"
                      name="Curious"
                      stroke="#7CB8D9"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="struggling"
                      name="Struggling"
                      stroke="#C97C7C"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <button
                type="button"
                onClick={() => void runClassify()}
                disabled={classifyBusy || !data.canClassify}
                className="rounded-[10px] px-4 py-2 text-[0.82rem] font-semibold transition-opacity disabled:opacity-45"
                style={{
                  backgroundColor: "rgba(200, 169, 110, 0.2)",
                  border: "1px solid rgba(200, 169, 110, 0.45)",
                  color: "#E8D5A8",
                }}
              >
                {classifyBusy
                  ? "Analyzing…"
                  : status !== "authenticated"
                    ? "Sign in to run analysis"
                    : data.unclassifiedSessionCount > 0
                      ? `Analyze next 10 conversations (${data.unclassifiedSessionCount} waiting)`
                      : "Refresh chart"}
              </button>
              <span style={{ color: "#6E6A62", fontSize: "0.78rem" }}>
                {data.canClassify
                  ? `${data.classifiedSessionCount} labeled · ${data.unclassifiedSessionCount} waiting`
                  : "Add ANTHROPIC_API_KEY to enable Claude labeling."}
              </span>
            </div>
            {classifyMessage && (
              <p className="mt-2 text-[0.8rem]" style={{ color: "#A8A49C" }}>
                {classifyMessage}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
