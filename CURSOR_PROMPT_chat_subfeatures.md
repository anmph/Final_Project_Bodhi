# Cursor Prompt — Chat sub-features (Home Practice, Identify, Go Temple)

Paste everything below into Cursor (Composer / Agent mode). Targeted at the `bodhi-main` Next.js 14 App Router project. Keep edits scoped — don't refactor unrelated code.

---

## Goal

Restructure the Chat area into three sub-features and add one new tracking surface:

1. **Home Practice** — a short questionnaire that returns a personalized practice plan from Claude.
2. **Identify** — the existing image-identify flow, now nested under Chat. Every identification is saved and surfaced on a new **Album** page inside Practice.
3. **Go Temple** — Claude returns recommended Buddhist centers with name, address, rating/notes, and a Maps link. Polite tone.

Stack reminders: Next.js 14 App Router, TypeScript, Tailwind, NextAuth (Google), MongoDB via Mongoose, `@anthropic-ai/sdk`. Existing chat uses streaming + tool use; new endpoints can be plain JSON. Reuse `getSessionUserId` from `src/lib/apiAuth.ts` and `connectToDatabase` from `src/lib/mongodb.ts`.

---

## 1. Routing changes

Existing top-level routes: `/chat`, `/scriptures`, `/meditate`, `/prayers`, `/identify`, `/insights`, `/dashboard`.

Make the Chat surface a parent with sub-tabs:

- `/chat` — landing tab list + the existing Bodhi conversation (keep current `chat/page.tsx` content, but show it under a sub-tab labeled **Talk** or **Bodhi** so we don't break the live chat).
- `/chat/home-practice` — new questionnaire flow.
- `/chat/identify` — move the existing `/identify` page here. Leave a redirect at `/identify` → `/chat/identify` so old links still work.
- `/chat/go-temple` — new "Go Temple" page.
- `/dashboard/album` — new Album page that lists saved identify entries (and any items the user explicitly saves from Go Temple).

**NavBar** (`src/components/NavBar.tsx`): remove the top-level `Identify` item. Keep `Chat` as the entry point.

Add a sub-nav component for chat sub-pages, modeled after `src/components/InsightsSubNav.tsx`. Place it inside a new `src/app/chat/layout.tsx` so it appears on every `/chat/*` page. Tabs: **Talk**, **Home Practice**, **Identify**, **Go Temple**.

In `src/app/dashboard/page.tsx`, add a link/button to the new `/dashboard/album` page (e.g. near the existing Identify summary tile).

---

## 2. Data model

Reuse `PracticeLog` (`src/models/PracticeLog.ts`) — it already supports `type: "identify"`. Add two new enum values: `"home_practice"` and `"go_temple"`. Update both the TS union and the Mongoose enum array. Keep the existing hot-reload model-clearing block.

For the Album we need richer data than `detail: string`, so add an optional `meta` field on `PracticeLog`:

```ts
meta?: {
  thumbnail?: string;       // data-URL or remote URL for identify entries
  tradition?: string;
  clues?: string;
  significance?: string;
  // go_temple
  templeName?: string;
  address?: string;
  mapsUrl?: string;
  rating?: number;
  notes?: string;
  // home_practice
  planSummary?: string;
};
```

Use `Schema.Types.Mixed` for `meta`. Backwards compatible with all existing rows.

---

## 3. New API routes

### `POST /api/chat/home-practice`

Body:
```ts
{
  goal: "calm" | "focus" | "grief" | "purpose" | "sleep" | "other";
  experience: "beginner" | "some" | "regular";
  minutesPerDay: number;        // 5 | 10 | 20 | 30
  tradition?: "any" | "theravada" | "mahayana" | "vajrayana" | "zen";
  notes?: string;               // free-text
}
```

- Auth required (`getSessionUserId`). 401 if unauthenticated.
- Call Claude (`claude-sonnet-4-20250514`, 1024 tokens) with a system prompt that asks for a 7-day practice plan in **strict JSON** with shape:
  ```ts
  {
    summary: string;            // 1–2 sentences, warm tone
    dailyMinutes: number;
    days: Array<{
      day: number;              // 1..7
      focus: string;            // e.g. "Mindfulness of breath"
      practice: string;         // 2–3 sentence guidance
      scriptureSlug?: string;   // optional, hint only
    }>;
    nextSteps: string[];        // 2–4 short suggestions
  }
  ```
- Parse defensively the same way `src/app/api/identify/route.ts` does (strip ``` fences, fall back gracefully).
- On success, write a `PracticeLog` with `type: "home_practice"`, `detail: <summary>`, `meta.planSummary: <summary>`.
- Return the parsed plan JSON.

### `POST /api/chat/go-temple`

Body:
```ts
{
  location: string;             // free text "Boston, MA" or "Hanoi"
  tradition?: string;           // optional filter
  radiusKm?: number;            // default 25
}
```

- Auth required.
- Prompt Claude for 3–6 Buddhist centers near the location. Strict JSON:
  ```ts
  {
    intro: string;              // polite, 1 sentence
    centers: Array<{
      name: string;
      tradition: string;
      address: string;
      mapsUrl: string;          // https://www.google.com/maps/search/?api=1&query=<urlencoded name + address>
      rating?: number;          // 0..5 if known, else omit
      notes: string;            // 1–2 sentences, respectful tone
      website?: string;
    }>;
    disclaimer: string;         // remind user to verify hours/visiting etiquette
  }
  ```
- The prompt must instruct Claude to **construct the `mapsUrl` itself** using the standard `https://www.google.com/maps/search/?api=1&query=` pattern — no external API call.
- Tone: warm, respectful, never commercial. Include a brief disclaimer that details may be outdated.
- Do **not** auto-save these to PracticeLog. Saving happens via a separate explicit action (see below).

### `POST /api/album/save`

Body:
```ts
{
  type: "identify" | "go_temple";
  detail: string;
  meta: PracticeLog["meta"];
}
```

- Auth required.
- Inserts a `PracticeLog` row. Used by Go Temple "Save" buttons. (Identify already auto-saves in its existing route — do not double-save.)

### `GET /api/album`

- Auth required.
- Returns `{ items: PracticeLog[] }` for the current user where `type IN ("identify", "go_temple")`, sorted by `date` desc, limit 100.

### Update `POST /api/identify` (existing)

When inserting the `PracticeLog`, also populate `meta` with `tradition`, `clues`, `significance`, and `thumbnail` (the base64 data-URL `data:<mediaType>;base64,<image>`). Keep `detail: parsed.name` for backward compatibility with the dashboard summary.

> Be careful: base64 images can be ~1–3 MB. Cap stored thumbnails — if `image.length > 400_000`, store `meta.thumbnail` as `undefined` (we'll show a placeholder in the album).

---

## 4. New pages / components

### `src/app/chat/layout.tsx`
Wraps `/chat/*`. Renders `NavBar` once and a sub-nav with the four tabs. Pages below should NOT render `NavBar` themselves — refactor existing `/chat/page.tsx` accordingly.

### `src/components/ChatSubNav.tsx`
Mirror `InsightsSubNav.tsx` styling. Items:
```ts
[
  { href: "/chat", label: "Talk" },
  { href: "/chat/home-practice", label: "Home Practice" },
  { href: "/chat/identify", label: "Identify" },
  { href: "/chat/go-temple", label: "Go Temple" },
]
```

### `src/app/chat/home-practice/page.tsx`
- Wrap in `AuthGate`.
- Form with the questionnaire fields above. Use the existing dark/gold Tailwind palette (look at `chat/page.tsx`, `prayers/page.tsx` for class patterns: `bg-dark-surface`, `border-dark-border`, `text-text-primary`, `bg-gold`, `font-display`).
- On submit, POST to `/api/chat/home-practice`, show loading state, render the returned plan as cards (one per day) plus the summary and next steps.
- Show a "Start over" button to retake.

### `src/app/chat/identify/page.tsx`
- Move contents of existing `src/app/identify/page.tsx` here essentially unchanged. Remove the `<NavBar />` since the layout supplies it.
- After a successful identify, show a small toast/banner: "Saved to your Album." with a link to `/dashboard/album`.

### `src/app/identify/page.tsx`
Replace with a redirect:
```tsx
import { redirect } from "next/navigation";
export default function IdentifyRedirect() {
  redirect("/chat/identify");
}
```

### `src/app/chat/go-temple/page.tsx`
- Wrap in `AuthGate`.
- Inputs: location (text), tradition (select, optional), radiusKm (slider or select).
- On submit, POST to `/api/chat/go-temple`. Render `intro` at the top, a list of centers as cards (name, tradition badge, address, rating stars if present, notes, website link, "Open in Maps" button → `mapsUrl`, "Save to Album" button → POSTs to `/api/album/save` with `type: "go_temple"` and the center's meta).
- Render the `disclaimer` in muted text at the bottom.

### `src/app/dashboard/album/page.tsx`
- Wrap in `AuthGate`.
- Fetch `/api/album` on mount.
- Filter tabs at top: **All / Identify / Temples**.
- Grid of cards. Identify cards show the thumbnail (or a lotus placeholder) + name + tradition + date. Temple cards show name + address + Maps link + rating.
- Clicking an Identify card opens a modal with the full clues + significance.
- Empty state: friendly copy pointing the user to `/chat/identify`.

---

## 5. Prompts (use these verbatim in the new routes)

**Home Practice system prompt:**

```
You are a compassionate Buddhist practice mentor. Design a gentle, realistic 7-day home practice plan tailored to the user's goal, experience level, available daily minutes, and preferred tradition. Use plain, respectful language. Never prescribe medical advice. If the user mentions distress, include a soft note suggesting professional support alongside practice.

Your entire reply must be ONLY valid JSON with this exact shape: {"summary": string, "dailyMinutes": number, "days": [{"day": number, "focus": string, "practice": string, "scriptureSlug"?: string}], "nextSteps": string[]}. No prose outside JSON. No markdown fences.
```

**Go Temple system prompt:**

```
You are a respectful Buddhist guide helping a practitioner find local sanghas and temples to visit. Recommend 3 to 6 well-known Buddhist centers near the user's location, optionally filtered by tradition. For each, provide name, tradition, address (street, city, country), a polite 1-2 sentence note about its character or visiting tone, and a Google Maps URL constructed as https://www.google.com/maps/search/?api=1&query=<URL-encoded "name, address">. Include rating only if you have reasonable confidence (0 to 5, one decimal). Include website only if widely known. Never invent specific phone numbers or hours. Always include a short disclaimer reminding the user to verify hours, visiting etiquette, and dress code before going.

Your entire reply must be ONLY valid JSON with this exact shape: {"intro": string, "centers": [{"name": string, "tradition": string, "address": string, "mapsUrl": string, "rating"?: number, "notes": string, "website"?: string}], "disclaimer": string}. No prose outside JSON. No markdown fences.
```

---

## 6. Acceptance checklist

- [ ] NavBar no longer shows "Identify" at the top level.
- [ ] `/chat` renders the layout with sub-nav: Talk / Home Practice / Identify / Go Temple. Active tab is highlighted.
- [ ] `/identify` redirects to `/chat/identify`. Existing chat session/history still works untouched.
- [ ] Home Practice questionnaire submits and renders a 7-day plan from Claude.
- [ ] Go Temple submits and renders 3–6 centers with working Maps links and a Save button.
- [ ] Identify auto-save now also writes `meta` (thumbnail under 400KB, tradition, clues, significance).
- [ ] `/dashboard/album` lists Identify and Temple entries, filterable, with thumbnails and modal detail.
- [ ] `PracticeLog` enum accepts `home_practice` and `go_temple` without dev-time errors.
- [ ] `npm run lint` passes. `npm run build` passes.

## 7. Out of scope (do not do)

- Real Google Places API integration. We're relying on Claude's knowledge + a Maps query URL.
- Image storage in S3/Cloudinary. Thumbnails stay inline (with size cap) for now.
- Chat tool-use refactor. The new sub-features are plain JSON endpoints, not tools wired into the streaming chat.
- Changing the existing streaming chat behavior on `/chat`.

## 8. After you finish

Print a short diff summary, list any TODOs you skipped, and surface any type errors you couldn't resolve.
