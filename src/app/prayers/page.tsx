"use client";

import Image from "next/image";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import NavBar from "@/components/NavBar";
import AuthGate from "@/components/auth/AuthGate";

interface PrayerCard {
  id: string;
  title: string;
  tradition: string;
  image: string;
  text: string;
}

const PRAYERS: PrayerCard[] = [
  {
    id: "taking-refuge",
    title: "Taking Refuge in the Three Jewels",
    tradition: "Foundational · All schools",
    image: "/prayers/taking-refuge.png",
    text:
      "I take refuge in the Buddha,\nThe one who shows the path of awakening.\nI take refuge in the Dharma,\nThe path of understanding and compassion.\nI take refuge in the Sangha,\nThe community that lives in mindfulness.",
  },
  {
    id: "repentance",
    title: "Repentance Verse",
    tradition: "Mahayana · Daily liturgy",
    image: "/prayers/repentance.png",
    text:
      "All unwholesome actions I have committed,\nArising from greed, anger, and ignorance,\nBorn of body, speech, and mind,\nI now sincerely repent them all.",
  },
  {
    id: "heart-sutra-short",
    title: "Heart Sutra (Short Recitation)",
    tradition: "Mahayana · Prajñāpāramitā",
    image: "/prayers/heart-sutra-short.png",
    text:
      "When Avalokiteshvara practiced deeply the Perfection of Wisdom,\nhe clearly saw that the five aggregates are empty,\nand thus transcended all suffering.\nForm is emptiness, emptiness is form.\nThe same is true of feeling, perception, formations, and consciousness.",
  },
  {
    id: "merit-dedication",
    title: "Merit Dedication",
    tradition: "Closing · All schools",
    image: "/prayers/merit-dedication.png",
    text:
      "May this merit be shared with all beings.\nMay all beings be peaceful, joyful, and free from suffering.\nMay wisdom and compassion flourish everywhere.",
  },
  {
    id: "five-precepts",
    title: "The Five Precepts",
    tradition: "Theravada · Lay practice",
    image: "/prayers/five-precepts.png",
    text:
      "I undertake the training to refrain from taking life.\nI undertake the training to refrain from taking what is not given.\nI undertake the training to refrain from sexual misconduct.\nI undertake the training to refrain from false speech.\nI undertake the training to refrain from intoxicants that cloud the mind.",
  },
  {
    id: "loving-kindness",
    title: "Loving-Kindness Meditation",
    tradition: "Mettā · Theravada origin",
    image: "/prayers/loving-kindness.png",
    text:
      "May I be happy. May I be peaceful. May I be free from suffering.\nMay you be happy. May you be peaceful. May you be free from suffering.\nMay all beings be happy. May all beings be peaceful.\nMay all beings be free from suffering.",
  },
  {
    id: "four-bodhisattva-vows",
    title: "The Four Bodhisattva Vows",
    tradition: "Mahayana · Zen lineage",
    image: "/prayers/four-bodhisattva-vows.png",
    text:
      "Beings are numberless; I vow to save them.\nDesires are inexhaustible; I vow to put an end to them.\nThe dharmas are boundless; I vow to master them.\nThe Buddha way is unsurpassable; I vow to attain it.",
  },
];

type CompletionState = "idle" | "saving" | "saved" | "error";

export default function PrayersPage() {
  return (
    <AuthGate message="Sign in with Google to log the prayers you read and build a daily practice streak.">
      <PrayersPageInner />
    </AuthGate>
  );
}

function PrayersPageInner() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [completionStates, setCompletionStates] = useState<
    Record<string, CompletionState>
  >({});
  const [completionErrors, setCompletionErrors] = useState<Record<string, string>>(
    {}
  );

  function toggleExpanded(id: string) {
    setExpandedId((cur) => (cur === id ? null : id));
  }

  async function markCompleted(prayer: PrayerCard) {
    setCompletionStates((prev) => ({ ...prev, [prayer.id]: "saving" }));
    setCompletionErrors((prev) => {
      const next = { ...prev };
      delete next[prayer.id];
      return next;
    });
    try {
      const res = await fetch("/api/prayer-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prayerId: prayer.id,
          prayerTitle: prayer.title,
        }),
      });
      if (!res.ok) {
        let userMsg = "Couldn't save — please try again.";
        if (res.status === 401) {
          userMsg =
            "Your session isn't linked to your saved profile. Sign out, sign in with Google again, then try once more.";
        } else {
          try {
            const j = (await res.json()) as { error?: string };
            if (typeof j.error === "string") userMsg = j.error;
          } catch {
            /* ignore */
          }
        }
        setCompletionErrors((prev) => ({ ...prev, [prayer.id]: userMsg }));
        throw new Error("request failed");
      }
      setCompletionStates((prev) => ({ ...prev, [prayer.id]: "saved" }));
    } catch {
      setCompletionStates((prev) => ({ ...prev, [prayer.id]: "error" }));
    }
  }

  return (
    <div className="relative z-10 max-w-[900px] mx-auto px-4 sm:px-8 pt-8 sm:pt-[52px] pb-12 min-h-screen">
      <NavBar />

      <header className="mb-8">
        <h1
          className="font-display text-[2.1rem] sm:text-[2.6rem] font-bold tracking-[-0.02em] leading-tight mb-2"
          style={{ color: "#F0EDE6" }}
        >
          Prayers and Chants
        </h1>
        <p
          className="font-display italic text-[1.03rem] leading-[1.6]"
          style={{ color: "#A8A49C" }}
        >
          A quiet space to return to foundational verses and cultivate daily
          practice.
        </p>
      </header>

      <div className="flex flex-col gap-4">
        {PRAYERS.map((prayer) => {
          const state = completionStates[prayer.id] ?? "idle";
          const isCompleted = state === "saved";
          const isOpen = expandedId === prayer.id;
          const panelId = `prayer-panel-${prayer.id}`;
          const headerId = `prayer-header-${prayer.id}`;

          return (
            <article
              key={prayer.id}
              className="rounded-[14px] border border-dark-border bg-dark-surface overflow-hidden transition-colors"
            >
              <button
                type="button"
                id={headerId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleExpanded(prayer.id)}
                className="w-full flex items-start gap-4 p-4 sm:p-5 text-left hover:bg-dark-card/60 transition-colors"
              >
                <div className="relative shrink-0 w-[min(42vw,160px)] sm:w-[180px] aspect-[10/7] rounded-lg overflow-hidden border border-dark-border bg-dark-card">
                  <Image
                    src={prayer.image}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 42vw, 180px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 flex flex-col gap-1 pr-2">
                  <span className="font-display text-[1.1rem] sm:text-[1.2rem] font-semibold text-text-primary leading-tight">
                    {prayer.title}
                  </span>
                  <span className="font-body text-[0.68rem] sm:text-[0.7rem] uppercase tracking-[0.08em] text-text-muted">
                    {prayer.tradition}
                  </span>
                </div>
                <ChevronDown
                  className={`shrink-0 w-5 h-5 mt-1 text-gold transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden
                />
              </button>

              {isOpen && (
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={headerId}
                  className="border-t border-dark-border animate-fade-in"
                >
                  <div className="px-4 sm:px-5 pt-4 pb-2">
                    <h3 className="font-body text-[0.72rem] font-bold tracking-[0.1em] uppercase text-text-muted mb-3">
                      Verses
                    </h3>
                    <p className="font-body text-[0.88rem] sm:text-[0.92rem] leading-[1.75] text-text-secondary whitespace-pre-line">
                      {prayer.text}
                    </p>
                  </div>

                  <div className="px-4 sm:px-5 pb-5 pt-4 mt-2 border-t border-dark-border">
                    <button
                      type="button"
                      disabled={state === "saving" || isCompleted}
                      onClick={(e) => {
                        e.stopPropagation();
                        void markCompleted(prayer);
                      }}
                      className="w-full max-w-md mx-auto block px-4 py-3 rounded-[10px] text-[0.78rem] sm:text-[0.82rem] font-semibold tracking-[0.05em] uppercase transition-colors"
                      style={{
                        backgroundColor: isCompleted
                          ? "rgba(200, 169, 110, 0.12)"
                          : "transparent",
                        color: "#C8A96E",
                        border: "1px solid #C8A96E",
                        opacity: state === "saving" || isCompleted ? 0.85 : 1,
                        cursor:
                          state === "saving" || isCompleted ? "default" : "pointer",
                      }}
                    >
                      {state === "saving"
                        ? "Logging…"
                        : isCompleted
                          ? "Completed"
                          : "Mark complete"}
                    </button>
                    {isCompleted && (
                      <p className="font-display italic text-[0.78rem] mt-3 text-center leading-snug text-text-secondary">
                        Recorded. Thank you for your practice today.
                      </p>
                    )}
                    {state === "error" && (
                      <p
                        className="text-[0.74rem] mt-3 text-center leading-snug"
                        style={{ color: "#E8A0A0" }}
                      >
                        {completionErrors[prayer.id] ??
                          "Couldn't save — please try again."}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
