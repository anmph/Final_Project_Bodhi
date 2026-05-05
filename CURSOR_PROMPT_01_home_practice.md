# Cursor Prompt — Step 1: Home Practice (under Chat)

Paste this into Cursor (Composer / Agent mode). Project: `bodhi-main` (Next.js 14 App Router, TypeScript, Tailwind, NextAuth, Mongoose, `@anthropic-ai/sdk`).

Scope strictly to what's listed. **Do not** modify the streaming chat behavior in `src/app/api/chat/route.ts` or refactor unrelated code.

---

## What we're building

A new `/chat/home-practice` page where the user answers 5 quick questions and gets back a personalized 7-day Buddhist practice plan from Claude. Plus the `/chat` sub-nav scaffolding we'll reuse for the next two sub-features (Identify, Go Temple).

---

## 1. Sub-nav scaffolding for `/chat/*`

Mirror the pattern in `src/app/insights/layout.tsx` + `src/components/InsightsSubNav.tsx`.

### Create `src/components/ChatSubNav.tsx`

A client component that renders four pill tabs in the same dark/gold style as `InsightsSubNav`. Highlight active via `usePathname()`.

Tabs:
```ts
[
  { href: "/chat", label: "Talk" },
  { href: "/chat/home-practice", label: "Home Practice" },
  { href: "/chat/identify", label: "Identify" },          // page added later
  { href: "/chat/go-temple", label: "Go Temple" },        // page added later
]
```

The `Identify` and `Go Temple` tabs will 404 for now — that's fine. Render them anyway.

### Create `src/app/chat/layout.tsx`

A server component that wraps `/chat/*` children. It should render `<NavBar />` once at the top, then `<ChatSubNav />`, then `{children}` inside the existing page container styles.

### Refactor `src/app/chat/page.tsx`

Remove its own `<NavBar />` import and JSX (the layout now supplies it). Leave all chat logic, streaming, and AuthGate behavior otherwise unchanged.

---

## 2. Data model

In `src/models/PracticeLog.ts`:

- Add `"home_practice"` to the `PracticeType` union.
- Add `"home_practice"` to the Mongoose enum array.
- Keep the existing dev-time `delete mongoose.models.PracticeLog` block so the schema reloads cleanly.

No new collection. We log a single row per generated plan.

---

## 3. API route — `POST /api/chat/home-practice`

Create `src/app/api/chat/home-practice/route.ts`.

### Request body

```ts
{
  goal: "calm" | "focus" | "grief" | "purpose" | "sleep" | "exploring" | "other";
  goalOther?: string;        // present when goal === "other"
  experience: "new" | "few_times" | "somewhat_regular" | "longtime";
  minutesPerDay: 5 | 10 | 20 | 30;
  timeOfDay: "morning" | "midday" | "evening" | "before_sleep" | "flexible";
  tradition: "any" | "theravada" | "mahayana" | "vajrayana" | "unsure";
}
```

### Behavior

- Auth required via `getSessionUserId()` from `src/lib/apiAuth.ts`. Return 401 if missing.
- Read `process.env.ANTHROPIC_API_KEY`. Return 503 with `{ error: "ANTHROPIC_API_KEY is not configured." }` if missing (mirror `src/app/api/identify/route.ts`).
- Validate body. Return 400 on bad input.
- Call Anthropic (`claude-sonnet-4-20250514`, max_tokens 1500) with the system prompt and user prompt below.
- Parse the response defensively: trim, strip ```json fences if present, `JSON.parse`. On failure return 502 with `{ error: "Could not parse plan." }`.
- On success, write a `PracticeLog` (best-effort, wrapped in try/catch — don't fail the request on log error):
  ```ts
  await PracticeLog.create({
    userId: new Types.ObjectId(uid),
    type: "home_practice",
    detail: parsed.summary,
    date: new Date(),
  });
  ```
- Respond with the parsed plan plus the user's inputs echoed back, so the client can render without re-fetching.

### System prompt (use verbatim)

```
You are a compassionate Buddhist practice mentor. Design a gentle, realistic 7-day home practice plan tailored to the practitioner's stated goal, experience, available daily minutes, preferred time of day, and tradition interest. Use plain, warm, respectful language — never preachy. Match the difficulty to their experience level. Match the energy of each day's practice to their preferred time of day (morning practices set intention, evening practices release the day, before-sleep practices favor body scan or metta). If their goal touches grief, sleep, or distress, weave in a soft note that practice complements but does not replace professional support when needed. Never give medical advice.

Your entire reply must be ONLY valid JSON with this exact shape:
{
  "summary": string,                                  // 1-2 sentences, warm, addressed to "you"
  "dailyMinutes": number,
  "days": [
    {
      "day": number,                                  // 1..7
      "title": string,                                // short, e.g. "Settling the breath"
      "practice": string,                             // 3-4 sentence guidance the user can follow
      "intention": string                             // single line, mantra-like
    }
  ],
  "nextSteps": string[]                               // 2-4 short suggestions for after day 7
}

No prose outside JSON. No markdown fences. No keys other than those listed.
```

### User prompt template

Build the user message by interpolating the form values into a short paragraph, e.g.:

```
Goal: <goal label, plus goalOther if provided>
Experience: <experience label>
Daily time: <minutesPerDay> minutes
Preferred time of day: <timeOfDay label>
Tradition interest: <tradition label>

Please create the plan.
```

Keep label maps simple and inline in the route file.

---

## 4. Page — `src/app/chat/home-practice/page.tsx`

Client component, wrapped in `<AuthGate message="Sign in with Google to design your home practice." />`.

### Layout

Two states: **Form** (default) and **Plan** (after submit).

### Form state

Render the five questions as styled groups. Use the existing dark/gold palette: `bg-dark-surface`, `bg-dark-card`, `border-dark-border`, `text-text-primary`, `text-text-secondary`, `text-text-muted`, `text-gold`, `bg-gold text-dark` for the active option, `font-display` for headings, `font-body` elsewhere. Mirror styles from `src/app/prayers/page.tsx` and `src/app/identify/page.tsx`.

Implement each question as a horizontal pill group (radio buttons styled as buttons). When `goal === "other"` is selected, reveal a single-line text input bound to `goalOther`.

Question copy (use exactly):

1. **What brings you to practice right now?**
   - "Calm anxiety or restlessness" → `calm`
   - "Build focus and steadiness" → `focus`
   - "Process grief or loss" → `grief`
   - "Find purpose or direction" → `purpose`
   - "Sleep better" → `sleep`
   - "Just exploring" → `exploring`
   - "Other" → `other` (reveals text input)

2. **Where are you in your journey?**
   - "New to all of this" → `new`
   - "Tried meditation a few times" → `few_times`
   - "I practice somewhat regularly" → `somewhat_regular`
   - "I've been at this for years" → `longtime`

3. **How much time can you give each day?**
   - "5 min" → `5`
   - "10 min" → `10`
   - "20 min" → `20`
   - "30+ min" → `30`

4. **When does practice fit best in your day?**
   - "Morning" → `morning`
   - "Midday" → `midday`
   - "Evening" → `evening`
   - "Before sleep" → `before_sleep`
   - "Whenever I can" → `flexible`

5. **Any tradition you're drawn to?**
   - "Open to whatever feels right" → `any`
   - "Theravada (Insight)" → `theravada`
   - "Mahayana (Zen, Pure Land)" → `mahayana`
   - "Vajrayana (Tibetan)" → `vajrayana`
   - "Not sure yet" → `unsure`

Submit button: full-width on mobile, gold, labeled "Design my plan". Disabled until question 1 has a value (others have sensible defaults).

While loading, swap the button to a disabled state with text "Listening to your intentions..." and show a soft pulse animation.

### Plan state

After successful submit:
- Top: a small `<header>` block with the warm `summary` text in `text-text-primary` and a tiny "Your daily commitment: X minutes" line under it.
- Seven cards in a vertical stack (or 2-col grid on `md:`), each showing `Day N`, the `title` (in `font-display`, gold), the `intention` italicized below, and the `practice` paragraph.
- Footer: `nextSteps` rendered as a small bulleted list under the heading "After day 7".
- A subdued "Start over" link/button that resets to the form state.

Use `useState` only — no localStorage. Plan does not need to persist across reloads (the PracticeLog covers history; we'll surface that on the Album page later).

### Error state

If the API returns an error, show a soft red banner above the form with the message and a retry hint. Don't lose the user's selections.

---

## 5. Acceptance checklist

- [ ] `/chat` still works exactly as before (streaming chat, character voice, history) — but now under the new layout with sub-nav.
- [ ] Sub-nav appears on `/chat` and `/chat/home-practice`. Active tab styled correctly.
- [ ] `/chat/home-practice` renders the five questions in the dark/gold style, with "Other" revealing a text input.
- [ ] Submitting the form calls `POST /api/chat/home-practice` and renders a 7-day plan with summary, day cards, and next steps.
- [ ] A `PracticeLog` row of type `home_practice` is created (verify via `src/app/api/debug/db/route.ts` or a quick mongo check).
- [ ] Form is disabled while loading and re-enabled after response.
- [ ] `npm run lint` passes. `npm run build` passes.
- [ ] No changes to `src/app/api/chat/route.ts` or `src/lib/tools.ts`.

## 6. Out of scope (do not do)

- The `/chat/identify` and `/chat/go-temple` pages and their APIs.
- The Album page on `/dashboard`.
- Any `meta` field changes on `PracticeLog`.
- Replacing or rewriting the existing chat streaming logic.

## 7. After you finish

Print a short summary of files created/changed, anything you skipped, and any TypeScript errors you couldn't resolve.
