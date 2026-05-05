"use client";

import { useState } from "react";
import AuthGate from "@/components/auth/AuthGate";
import type {
  HomePracticeGoal as Goal,
  HomePracticeExperience as Experience,
  HomePracticeMinutesPerDay as MinutesPerDay,
  HomePracticeTimeOfDay as TimeOfDay,
  HomePracticeTradition as Tradition,
  HomePracticePlan,
} from "@/lib/homePracticePlan";

const GOAL_OPTIONS: { value: Goal; label: string }[] = [
  { value: "calm", label: "Calm anxiety or restlessness" },
  { value: "focus", label: "Build focus and steadiness" },
  { value: "grief", label: "Process grief or loss" },
  { value: "purpose", label: "Find purpose or direction" },
  { value: "sleep", label: "Sleep better" },
  { value: "exploring", label: "Just exploring" },
  { value: "other", label: "Other" },
];

const EXPERIENCE_OPTIONS: { value: Experience; label: string }[] = [
  { value: "new", label: "New to all of this" },
  { value: "few_times", label: "Tried meditation a few times" },
  { value: "somewhat_regular", label: "I practice somewhat regularly" },
  { value: "longtime", label: "I've been at this for years" },
];

const MINUTES_OPTIONS: { value: MinutesPerDay; label: string }[] = [
  { value: 5, label: "5 min" },
  { value: 10, label: "10 min" },
  { value: 20, label: "20 min" },
  { value: 30, label: "30+ min" },
];

const TIME_OPTIONS: { value: TimeOfDay; label: string }[] = [
  { value: "morning", label: "Morning" },
  { value: "midday", label: "Midday" },
  { value: "evening", label: "Evening" },
  { value: "before_sleep", label: "Before sleep" },
  { value: "flexible", label: "Whenever I can" },
];

const TRADITION_OPTIONS: { value: Tradition; label: string }[] = [
  { value: "any", label: "Open to whatever feels right" },
  { value: "theravada", label: "Theravada (Insight)" },
  { value: "mahayana", label: "Mahayana (Zen, Pure Land)" },
  { value: "vajrayana", label: "Vajrayana (Tibetan)" },
  { value: "unsure", label: "Not sure yet" },
];

function cn(...parts: Array<string | false | undefined>) {
  return parts.filter(Boolean).join(" ");
}

function PillRadioRow<T extends string | number>({
  name,
  value,
  onChange,
  options,
}: {
  name: string;
  /** When null, no pill appears selected. */
  value: T | null;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div
      className="flex flex-wrap gap-2"
      role="radiogroup"
      aria-label={name}
    >
      {options.map((o) => {
        const selected = value !== null && value === o.value;
        return (
          <label
            key={String(o.value)}
            className={cn(
              "cursor-pointer rounded-[10px] px-3 py-2.5 text-[0.78rem] sm:text-[0.82rem] font-body font-semibold border transition-colors duration-200 select-none",
              selected
                ? "bg-gold text-dark border-gold"
                : "bg-dark-surface text-text-secondary border-dark-border hover:bg-dark-card hover:text-text-primary"
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={selected}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

type Phase = "form" | "plan";

const DEFAULT_EXPERIENCE: Experience = "new";
const DEFAULT_MINUTES: MinutesPerDay = 5;
const DEFAULT_TIME: TimeOfDay = "morning";
const DEFAULT_TRADITION: Tradition = "any";

function HomePracticeInner() {
  const [phase, setPhase] = useState<Phase>("form");

  const [goal, setGoal] = useState<Goal | null>(null);
  const [goalOther, setGoalOther] = useState("");
  const [experience, setExperience] =
    useState<Experience>(DEFAULT_EXPERIENCE);
  const [minutesPerDay, setMinutesPerDay] =
    useState<MinutesPerDay>(DEFAULT_MINUTES);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(DEFAULT_TIME);
  const [tradition, setTradition] = useState<Tradition>(DEFAULT_TRADITION);

  const [plan, setPlan] = useState<HomePracticePlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsGoalOther = goal === "other";
  const goalReady =
    goal !== null && (!needsGoalOther || goalOther.trim().length > 0);
  const canSubmit = goalReady && !isLoading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || goal === null) return;
    setError(null);
    setIsLoading(true);

    const payload: Record<string, unknown> = {
      goal,
      experience,
      minutesPerDay,
      timeOfDay,
      tradition,
    };
    if (needsGoalOther) {
      payload.goalOther = goalOther.trim();
    }

    try {
      const res = await fetch("/api/chat/home-practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg =
          typeof data?.error === "string"
            ? data.error
            : "Could not generate your plan.";
        throw new Error(msg);
      }

      if (!data.plan) {
        throw new Error("Unexpected response from server.");
      }

      setPlan(data.plan as HomePracticePlan);
      setPhase("plan");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartOver = () => {
    setPhase("form");
    setPlan(null);
    setError(null);
  };

  if (phase === "plan" && plan) {
    return (
      <div className="font-body w-full flex flex-col gap-8 pb-10 animate-fade-in">
        <header className="space-y-2">
          <p className="text-[0.95rem] sm:text-[1.02rem] leading-relaxed text-text-primary m-0">
            {plan.summary}
          </p>
          <p className="text-[0.72rem] sm:text-[0.75rem] text-text-muted m-0 tracking-wide">
            Your daily commitment: {plan.dailyMinutes} minutes
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plan.days.map((d) => (
            <article
              key={d.day}
              className="rounded-xl border border-dark-border bg-dark-card p-4 sm:p-5 flex flex-col gap-2"
            >
              <p className="text-[0.72rem] font-body font-semibold uppercase tracking-[0.08em] text-text-muted m-0">
                Day {d.day}
              </p>
              <h3 className="font-display text-[1.05rem] sm:text-[1.1rem] text-gold m-0 leading-snug">
                {d.title}
              </h3>
              <p className="font-body text-[0.86rem] sm:text-[0.9rem] italic text-text-secondary m-0 leading-relaxed">
                {d.intention}
              </p>
              <p className="font-body text-[0.88rem] sm:text-[0.92rem] leading-[1.65] text-text-primary m-0 pt-1">
                {d.practice}
              </p>
            </article>
          ))}
        </div>

        <footer className="border-t border-dark-border pt-6">
          <h4 className="font-display text-[0.95rem] text-text-primary m-0 mb-3">
            After day 7
          </h4>
          <ul className="m-0 pl-5 list-disc space-y-1.5 text-[0.86rem] text-text-secondary font-body">
            {plan.nextSteps.map((s, i) => (
              <li key={i} className="leading-relaxed">
                {s}
              </li>
            ))}
          </ul>
        </footer>

        <button
          type="button"
          onClick={handleStartOver}
          className="self-start font-body text-[0.88rem] text-text-muted hover:text-gold transition-colors underline underline-offset-[3px] decoration-dark-border hover:decoration-gold"
        >
          Start over
        </button>
      </div>
    );
  }

  return (
    <div className="font-body w-full flex flex-col gap-8 pb-8">
      <header>
        <h1 className="font-display text-[1.65rem] sm:text-[1.85rem] mb-2 text-text-primary">
          Home practice
        </h1>
        <p className="font-body text-[0.92rem] leading-relaxed m-0 text-text-secondary">
          A gentle 7-day plan shaped around your life — one step at a time.
        </p>
      </header>

      {error && (
        <div
          className="rounded-lg border border-red-900/35 bg-red-950/25 px-4 py-3"
          role="alert"
        >
          <p className="m-0 text-[0.88rem] leading-relaxed text-red-200/95">
            {error}
          </p>
          <p className="m-0 mt-2 text-[0.8rem] leading-relaxed text-red-300/75">
            Your answers are still here — adjust anything you like and try
            again.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <section className="rounded-xl border border-dark-border bg-dark-surface p-4 sm:p-5 space-y-3">
          <h2 className="font-body text-[0.82rem] font-semibold uppercase tracking-[0.06em] text-text-muted m-0">
            What brings you to practice right now?
          </h2>
          <PillRadioRow<Goal>
            name="goal"
            value={goal}
            onChange={(v) => {
              setGoal(v as Goal);
              if (v !== "other") setGoalOther("");
            }}
            options={GOAL_OPTIONS}
          />
          {goal === null && (
            <p className="text-[0.72rem] text-text-muted m-0">
              Choose one option above to continue.
            </p>
          )}
          {needsGoalOther && (
            <div className="pt-1">
              <label
                htmlFor="goalOther"
                className="sr-only"
              >
                Describe your goal
              </label>
              <input
                id="goalOther"
                type="text"
                value={goalOther}
                onChange={(e) => setGoalOther(e.target.value)}
                placeholder="A few words…"
                autoComplete="off"
                className="w-full rounded-[10px] border border-dark-border bg-dark-card px-3 py-2.5 font-body text-[0.88rem] text-text-primary placeholder:text-text-muted outline-none focus:border-gold focus:ring-1 focus:ring-gold/40"
              />
            </div>
          )}
        </section>

        <section className="rounded-xl border border-dark-border bg-dark-surface p-4 sm:p-5 space-y-3">
          <h2 className="font-body text-[0.82rem] font-semibold uppercase tracking-[0.06em] text-text-muted m-0">
            Where are you in your journey?
          </h2>
          <PillRadioRow<Experience>
            name="experience"
            value={experience}
            onChange={(v) => setExperience(v)}
            options={EXPERIENCE_OPTIONS}
          />
        </section>

        <section className="rounded-xl border border-dark-border bg-dark-surface p-4 sm:p-5 space-y-3">
          <h2 className="font-body text-[0.82rem] font-semibold uppercase tracking-[0.06em] text-text-muted m-0">
            How much time can you give each day?
          </h2>
          <PillRadioRow<MinutesPerDay>
            name="minutesPerDay"
            value={minutesPerDay}
            onChange={(v) => setMinutesPerDay(v)}
            options={MINUTES_OPTIONS}
          />
        </section>

        <section className="rounded-xl border border-dark-border bg-dark-surface p-4 sm:p-5 space-y-3">
          <h2 className="font-body text-[0.82rem] font-semibold uppercase tracking-[0.06em] text-text-muted m-0">
            When does practice fit best in your day?
          </h2>
          <PillRadioRow<TimeOfDay>
            name="timeOfDay"
            value={timeOfDay}
            onChange={(v) => setTimeOfDay(v)}
            options={TIME_OPTIONS}
          />
        </section>

        <section className="rounded-xl border border-dark-border bg-dark-surface p-4 sm:p-5 space-y-3">
          <h2 className="font-body text-[0.82rem] font-semibold uppercase tracking-[0.06em] text-text-muted m-0">
            Any tradition you&apos;re drawn to?
          </h2>
          <PillRadioRow<Tradition>
            name="tradition"
            value={tradition}
            onChange={(v) => setTradition(v)}
            options={TRADITION_OPTIONS}
          />
        </section>

        <button
          type="submit"
          disabled={!canSubmit}
          className={cn(
            "w-full sm:w-auto sm:min-w-[220px] rounded-[12px] py-3.5 px-6 font-body font-semibold text-[0.95rem] transition-opacity border",
            isLoading
              ? "animate-pulse bg-gold/85 text-dark border-gold cursor-not-allowed opacity-90"
              : canSubmit
                ? "bg-gold text-dark border-gold hover:opacity-95 cursor-pointer"
                : "bg-dark-card text-text-muted border-dark-border cursor-not-allowed opacity-60"
          )}
        >
          {isLoading ? "Listening to your intentions…" : "Design my plan"}
        </button>
      </form>
    </div>
  );
}

export default function HomePracticePage() {
  return (
    <AuthGate message="Sign in with Google to design your home practice.">
      <div className="flex flex-col flex-1 min-h-0 w-full">
        <HomePracticeInner />
      </div>
    </AuthGate>
  );
}
