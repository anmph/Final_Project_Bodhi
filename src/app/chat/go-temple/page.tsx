"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AuthGate from "@/components/auth/AuthGate";
import type { GoTempleCenter, GoTemplePlan } from "@/lib/goTemple";

type Phase = "form" | "results";

function normalizeUrlKey(u: string): string {
  return u.trim().replace(/\/$/, "").toLowerCase();
}

function GoTempleInner() {
  const [phase, setPhase] = useState<Phase>("form");
  const [query, setQuery] = useState("");
  const [plan, setPlan] = useState<GoTemplePlan | null>(null);
  const [lastQuery, setLastQuery] = useState("");
  const [searchAvailable, setSearchAvailable] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedUrlKeys, setSavedUrlKeys] = useState<Set<string>>(new Set());
  /** Mongo ids for rows in Practice → Travel log (deep-link targets). */
  const [logEntryIdByUrlKey, setLogEntryIdByUrlKey] = useState<
    Record<string, string>
  >({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadSaved = useCallback(async () => {
    try {
      const res = await fetch("/api/travel-temples", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        entries?: { url: string; id: string }[];
      };
      const keys = new Set<string>();
      const idMap: Record<string, string> = {};
      for (const e of data.entries ?? []) {
        const k = normalizeUrlKey(e.url);
        keys.add(k);
        if (e.id) idMap[k] = e.id;
      }
      setSavedUrlKeys(keys);
      setLogEntryIdByUrlKey(idMap);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 3 || isLoading) return;
    setError(null);
    setIsLoading(true);
    setPlan(null);

    try {
      const res = await fetch("/api/chat/go-temple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg =
          typeof data?.error === "string"
            ? data.error
            : "Could not get recommendations.";
        throw new Error(msg);
      }

      if (!data.plan) throw new Error("Unexpected response.");

      setPlan(data.plan as GoTemplePlan);
      setLastQuery(typeof data.query === "string" ? data.query : q);
      setSearchAvailable(Boolean(data.searchAvailable));
      setPhase("results");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async (center: GoTempleCenter) => {
    const key = normalizeUrlKey(center.url);
    if (savedUrlKeys.has(key)) return;
    setSavingKey(center.url);
    setError(null);
    try {
      const res = await fetch("/api/travel-temples", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: center.name,
          url: center.url,
          locationHint: center.locationHint,
          synthesizedRating: center.synthesizedRating,
          summary: center.summary,
          searchQuery: lastQuery,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        id?: string;
      };
      if (!res.ok) {
        throw new Error(
          typeof data?.error === "string" ? data.error : "Could not save."
        );
      }
      setSavedUrlKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      if (typeof data.id === "string") {
        setLogEntryIdByUrlKey((prev) => ({ ...prev, [key]: data.id as string }));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Save failed. Try again."
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleNewSearch = () => {
    setPhase("form");
    setPlan(null);
    setError(null);
  };

  if (phase === "results" && plan) {
    return (
      <div className="font-body w-full flex flex-col gap-8 pb-10 animate-fade-in">
        {!searchAvailable && (
          <p
            className="rounded-lg border border-dark-border bg-dark-surface px-4 py-3 text-[0.86rem] text-text-secondary m-0"
            role="status"
          >
            Live web search was unavailable (add{" "}
            <span className="text-gold">TAVILY_API_KEY</span> to surface real
            listings). The guidance below is general only — verify any venue
            before visiting.
          </p>
        )}

        <header className="space-y-2">
          <p className="text-[0.95rem] sm:text-[1.02rem] leading-relaxed text-text-primary m-0">
            {plan.finalRecommendation}
          </p>
          <p className="text-[0.72rem] text-text-muted m-0 tracking-wide">
            Your search: &ldquo;{lastQuery}&rdquo;
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plan.centers.map((c) => {
            const key = normalizeUrlKey(c.url);
            const saved = savedUrlKeys.has(key);
            const saving = savingKey === c.url;
            return (
              <article
                key={c.url}
                className="rounded-xl border border-dark-border bg-dark-card p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-col gap-1">
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-display text-[1.08rem] text-gold hover:text-gold-light transition-colors"
                  >
                    {c.name}
                  </a>
                  <span className="text-[0.78rem] text-text-muted">
                    {c.locationHint}
                  </span>
                </div>
                <p className="text-[0.82rem] text-text-secondary italic m-0 leading-relaxed border-l-2 border-gold/40 pl-3">
                  {c.synthesizedRating}
                </p>
                <p className="text-[0.88rem] text-text-primary m-0 leading-relaxed">
                  {c.summary}
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 border-t border-dark-border mt-1">
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[0.78rem] font-semibold text-gold underline underline-offset-2 hover:text-gold-light"
                  >
                    Temple website
                  </a>
                  {saved && logEntryIdByUrlKey[key] ? (
                    <Link
                      href={`/dashboard#travel-temple-${logEntryIdByUrlKey[key]}`}
                      className="text-[0.78rem] font-semibold text-text-secondary underline underline-offset-2 hover:text-gold"
                    >
                      Open in Practice travel log
                    </Link>
                  ) : (
                    <Link
                      href="/dashboard#travel-log"
                      className="text-[0.78rem] text-text-muted underline underline-offset-2 hover:text-gold"
                    >
                      Practice travel log
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  disabled={saved || saving}
                  onClick={() => void handleSave(c)}
                  className="mt-1 w-full sm:w-auto rounded-[10px] border px-4 py-2.5 text-[0.82rem] font-semibold transition-colors disabled:opacity-60"
                  style={{
                    backgroundColor: saved ? "rgba(200, 169, 110, 0.12)" : "transparent",
                    borderColor: "#C8A96E",
                    color: "#C8A96E",
                  }}
                >
                  {saving
                    ? "Saving…"
                    : saved
                      ? "Saved in travel log"
                      : "Save this temple"}
                </button>
              </article>
            );
          })}
        </div>

        {plan.centers.length === 0 && (
          <p className="text-text-secondary text-[0.9rem] m-0">
            No verified listings matched from live search. Try a different city,
            neighborhood, or tradition in your question.
          </p>
        )}

        <button
          type="button"
          onClick={handleNewSearch}
          className="self-start font-body text-[0.88rem] text-text-muted hover:text-gold transition-colors underline underline-offset-[3px]"
        >
          New search
        </button>

        {error && (
          <div
            className="rounded-lg border border-red-900/35 bg-red-950/25 px-4 py-3"
            role="alert"
          >
            <p className="m-0 text-[0.88rem] text-red-200/95">{error}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="font-body w-full flex flex-col gap-8 pb-8">
      <header>
        <h1 className="font-display text-[1.65rem] sm:text-[1.85rem] mb-2 text-text-primary">
          Go temple
        </h1>
        <p className="text-[0.92rem] leading-relaxed m-0 text-text-secondary">
          Describe where you&apos;ll be and what you&apos;re looking for — Bodhi
          suggests centers with links, a sense of how people talk about them,
          and a clear recommendation. Save favorites to your travel log.
        </p>
      </header>

      {error && (
        <div
          className="rounded-lg border border-red-900/35 bg-red-950/25 px-4 py-3"
          role="alert"
        >
          <p className="m-0 text-[0.88rem] text-red-200/95">{error}</p>
          <p className="m-0 mt-2 text-[0.8rem] text-red-300/75">
            Check your connection and try again — your text is still in the box.
          </p>
        </div>
      )}

      <form onSubmit={handleSearch} className="flex flex-col gap-4">
        <label className="block">
          <span className="font-body text-[0.82rem] font-semibold uppercase tracking-[0.06em] text-text-muted mb-2 block">
            Ask about Buddhist centers
          </span>
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            rows={4}
            placeholder='e.g. "Zen centers near Portland with weekend sits" or "Theravada temple in Houston"'
            className="w-full rounded-xl border border-dark-border bg-dark-surface px-4 py-3 text-[0.94rem] text-text-primary placeholder:text-text-muted outline-none focus:border-gold focus:ring-1 focus:ring-gold/40 resize-y min-h-[120px]"
            disabled={isLoading}
          />
        </label>

        <button
          type="submit"
          disabled={query.trim().length < 3 || isLoading}
          className={
            isLoading
              ? "w-full sm:w-auto animate-pulse rounded-[12px] border border-gold bg-gold/90 py-3.5 px-6 font-semibold text-dark cursor-wait opacity-95"
              : "w-full sm:w-auto rounded-[12px] border border-gold bg-gold py-3.5 px-6 font-semibold text-dark hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed disabled:bg-dark-card disabled:text-text-muted disabled:border-dark-border"
          }
        >
          {isLoading ? "Finding places…" : "Find centers"}
        </button>
      </form>
    </div>
  );
}

export default function GoTemplePage() {
  return (
    <AuthGate message="Sign in with Google to search centers and save them to your travel log.">
      <div className="flex flex-col flex-1 min-h-0 w-full">
        <GoTempleInner />
      </div>
    </AuthGate>
  );
}
