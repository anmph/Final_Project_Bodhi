"use client";

import Link from "next/link";
import AuthButton from "@/components/auth/AuthButton";

const QUOTES = [
  { text: "Peace comes from within. Do not seek it without.", source: "Siddhartha Gautama" },
  {
    text: "In the end, only three things matter: how much you loved, how gently you lived, and how gracefully you let go.",
    source: "Attributed to the Buddha",
  },
  { text: "The mind is everything. What you think, you become.", source: "Dhammapada" },
  {
    text: "Do not dwell in the past, do not dream of the future, concentrate the mind on the present moment.",
    source: "The Buddha",
  },
  {
    text: "Holding onto anger is like drinking poison and expecting the other person to die.",
    source: "Attributed to the Buddha",
  },
  { text: "You yourself must strive. The Buddhas only point the way.", source: "Dhammapada 276" },
  { text: "There is no path to happiness: happiness is the path.", source: "Attributed to the Buddha" },
];

const PATHS: { href: string; title: string; description: string }[] = [
  {
    href: "/chat",
    title: "Converse",
    description: "Seek guidance through conversation with an AI grounded in authentic Buddhist texts.",
  },
  {
    href: "/scriptures",
    title: "Read",
    description: "Explore sacred Buddhist scriptures across all traditions, from Pali to Zen.",
  },
  {
    href: "/meditate",
    title: "Meditate",
    description: "Practice mindfulness with a calm, distraction-free guided timer.",
  },
  {
    href: "/prayers",
    title: "Pray",
    description: "Daily prayers, chants, and dedications to anchor your practice.",
  },
  {
    href: "/identify",
    title: "Identify",
    description: "Discover Buddhist art, figures, and iconography from around the world.",
  },
  {
    href: "/dashboard",
    title: "Reflect",
    description: "Track your journey, your streak, and the teachings that have shaped you.",
  },
];

function getTodaysQuote() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now.getTime() - start.getTime();
  const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
  return QUOTES[dayOfYear % QUOTES.length];
}

export default function LandingPage() {
  const quote = getTodaysQuote();

  return (
    <div className="relative z-10 min-h-screen">
      <div className="absolute top-5 right-6 sm:top-7 sm:right-10 z-20">
        <AuthButton />
      </div>

      <main className="relative max-w-[880px] mx-auto px-4 sm:px-8 pt-[60px] pb-20">
        <header className="text-center mb-14 animate-[fadeInDown_0.8s_ease-out]">
          <span className="block text-[40px] leading-none mb-3 text-gold opacity-85">☸</span>
          <h1 className="font-display text-[3.4rem] leading-[1.1] tracking-[-0.02em] font-bold text-text-primary mb-3">
            Bodhi
          </h1>
          <p className="font-display italic text-[1.25rem] text-text-secondary tracking-[0.01em] max-w-[640px] mx-auto">
            An AI companion that makes Buddhist practice feel simple, personal, and impossible to forget.
          </p>
          <div className="w-[60px] h-[2px] bg-gold rounded-[1px] mx-auto mt-6" />
        </header>

        <section
          className="text-center mb-14 animate-[fadeIn_0.8s_ease-out_0.15s_both]"
          aria-label="Daily wisdom"
        >
          <p className="font-display italic text-[1.05rem] leading-[1.6] text-gold-light max-w-[620px] mx-auto px-4">
            &ldquo;{quote.text}&rdquo;
          </p>
          <p className="text-[0.82rem] text-text-muted mt-2 tracking-wide uppercase">
            — {quote.source}
          </p>
        </section>

        <section
          className="animate-[fadeIn_0.8s_ease-out_0.3s_both]"
          aria-label="Practice paths"
        >
          <h2 className="font-display text-[1.8rem] font-semibold text-gold-light mb-7 text-center sm:text-left">
            Choose your path
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {PATHS.map((path) => (
              <Link
                key={path.href}
                href={path.href}
                className="group block bg-dark-card border border-dark-border rounded-[10px] p-5 transition-[border-color,transform] duration-300 ease-out hover:border-gold hover:-translate-y-0.5"
              >
                <h3 className="font-display text-[1.15rem] font-semibold text-text-primary mb-1.5 group-hover:text-gold-light transition-colors">
                  {path.title}
                </h3>
                <p className="text-[0.88rem] text-text-muted leading-[1.6]">
                  {path.description}
                </p>
              </Link>
            ))}
          </div>
        </section>

        <footer className="text-center mt-16 pt-6 border-t border-dark-border text-text-muted text-[0.82rem]">
          Bodhi — built with mindfulness ☸
        </footer>
      </main>
    </div>
  );
}
