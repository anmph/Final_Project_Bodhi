"use client";

import Image from "next/image";
import { useState } from "react";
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
  const [completionStates, setCompletionStates] = useState<
    Record<string, CompletionState>
  >({});
  const [completionErrors, setCompletionErrors] = useState<Record<string, string>>(
    {}
  );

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

      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th
                scope="col"
                style={{ width: "38%" }}
                className="font-body text-[0.72rem] sm:text-[0.78rem] font-bold tracking-[0.1em] uppercase text-text-muted text-left px-3 sm:px-4 py-3 border-b-2 border-dark-border"
              >
                Prayer
              </th>
              <th
                scope="col"
                style={{ width: "42%" }}
                className="font-body text-[0.72rem] sm:text-[0.78rem] font-bold tracking-[0.1em] uppercase text-text-muted text-left px-3 sm:px-4 py-3 border-b-2 border-dark-border"
              >
                Verses
              </th>
              <th
                scope="col"
                style={{ width: "20%" }}
                className="font-body text-[0.72rem] sm:text-[0.78rem] font-bold tracking-[0.1em] uppercase text-text-muted text-left px-3 sm:px-4 py-3 border-b-2 border-dark-border"
              >
                Practice
              </th>
            </tr>
          </thead>
          <tbody>
            {PRAYERS.map((prayer) => {
              const state = completionStates[prayer.id] ?? "idle";
              const isCompleted = state === "saved";
              return (
                <tr
                  key={prayer.id}
                  className="group transition-colors duration-200 hover:bg-dark-surface"
                >
                  <td className="align-top px-3 sm:px-4 py-5 sm:py-6 border-b border-dark-border">
                    <div className="relative w-full max-w-[300px] aspect-[10/7] mb-3 rounded-lg overflow-hidden border border-dark-border bg-dark-surface">
                      <Image
                        src={prayer.image}
                        alt={prayer.title}
                        fill
                        sizes="(max-width: 640px) 60vw, 300px"
                        className="object-cover"
                      />
                    </div>
                    <span className="font-display text-[1.15rem] sm:text-[1.25rem] font-semibold text-text-primary block leading-tight mb-2">
                      {prayer.title}
                    </span>
                    <span className="font-body text-[0.7rem] uppercase tracking-[0.08em] text-text-muted">
                      {prayer.tradition}
                    </span>
                  </td>
                  <td className="align-top px-3 sm:px-4 py-5 sm:py-6 border-b border-dark-border">
                    <p className="font-body text-[0.88rem] sm:text-[0.92rem] leading-[1.7] text-text-secondary whitespace-pre-line">
                      {prayer.text}
                    </p>
                  </td>
                  <td className="align-top px-3 sm:px-4 py-5 sm:py-6 border-b border-dark-border">
                    <button
                      type="button"
                      disabled={state === "saving" || isCompleted}
                      onClick={() => markCompleted(prayer)}
                      className="w-full px-3 py-2 rounded-md text-[0.75rem] sm:text-[0.78rem] font-semibold tracking-[0.05em] uppercase transition-colors text-left sm:text-center"
                      style={{
                        backgroundColor: isCompleted
                          ? "rgba(200, 169, 110, 0.12)"
                          : "transparent",
                        color: "#C8A96E",
                        border: "1px solid #C8A96E",
                        opacity:
                          state === "saving" || isCompleted ? 0.75 : 1,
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
                      <p className="font-display italic text-[0.78rem] mt-2 leading-snug text-text-secondary">
                        Recorded. Thank you for your practice today.
                      </p>
                    )}
                    {state === "error" && (
                      <p
                        className="text-[0.74rem] mt-2 leading-snug"
                        style={{ color: "#E8A0A0" }}
                      >
                        {completionErrors[prayer.id] ??
                          "Couldn't save — please try again."}
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
