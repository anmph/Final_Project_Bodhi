import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { getSessionUserId } from "@/lib/apiAuth";
import type { GoTempleCenter, GoTemplePlan } from "@/lib/goTemple";
import type { SearchResult } from "@/lib/webSearch";
import { webSearch } from "@/lib/webSearch";

const SYSTEM_PROMPT = `You help Buddhists find real meditation centers and temples to visit. You receive web search snippets — each has a real URL you MUST treat as the only allowed links.

Rules:
- Only recommend centers whose official page URL appears exactly in the WEB RESULTS list below. Never invent, guess, or substitute URLs.
- If WEB RESULTS is empty, set "centers" to [] and explain kindly in "finalRecommendation" that live listings need search enabled, and give general tips without naming fake venues or links.
- "synthesizedRating" is your concise synthesis of what reviewers or articles suggest (calm atmosphere, busy weekends, parking, teaching style, accessibility). If snippets lack review signals, say something neutral like "Limited online commentary — worth calling ahead."
- "summary" is 2–3 sentences on what this place offers (tradition, retreats, drop-in sits, language) grounded ONLY in the snippets.
- "finalRecommendation" ties the user's goal to 2–4 sentences: which option(s) fit best and practical next steps (check hours, RSVP).

Your entire reply must be ONLY valid JSON with this shape:
{
  "finalRecommendation": string,
  "centers": [
    {
      "name": string,
      "url": string,
      "locationHint": string,
      "synthesizedRating": string,
      "summary": string
    }
  ]
}

No prose outside JSON. No markdown fences. Do not add keys beyond those shown. Use at most 5 centers; prefer 3–5 strong matches.`;

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fence ? fence[1].trim() : trimmed;
}

function parsePlan(raw: string): GoTemplePlan | null {
  const candidate = stripJsonFence(raw);
  let o: unknown;
  try {
    o = JSON.parse(candidate);
  } catch {
    return null;
  }
  if (!o || typeof o !== "object") return null;
  const r = o as Record<string, unknown>;
  if (typeof r.finalRecommendation !== "string") return null;
  if (!Array.isArray(r.centers)) return null;
  const centers: GoTempleCenter[] = [];
  for (const item of r.centers) {
    if (!item || typeof item !== "object") return null;
    const c = item as Record<string, unknown>;
    if (
      typeof c.name !== "string" ||
      typeof c.url !== "string" ||
      typeof c.locationHint !== "string" ||
      typeof c.synthesizedRating !== "string" ||
      typeof c.summary !== "string"
    ) {
      return null;
    }
    centers.push({
      name: c.name,
      url: c.url,
      locationHint: c.locationHint,
      synthesizedRating: c.synthesizedRating,
      summary: c.summary,
    });
  }
  return { finalRecommendation: r.finalRecommendation, centers };
}

function urlsMatch(a: string, b: string): boolean {
  const na = a.trim().replace(/\/$/, "");
  const nb = b.trim().replace(/\/$/, "");
  return na === nb || na.toLowerCase() === nb.toLowerCase();
}

function filterCentersByAllowedUrls(
  centers: GoTempleCenter[],
  results: SearchResult[]
): GoTempleCenter[] {
  if (results.length === 0) return [];
  return centers.filter((c) =>
    results.some((r) => urlsMatch(r.url, c.url))
  );
}

export async function POST(req: Request) {
  const uid = await getSessionUserId();
  if (!uid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not configured." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const q =
    typeof (body as { query?: string }).query === "string"
      ? (body as { query: string }).query.trim()
      : "";
  if (!q || q.length < 3) {
    return NextResponse.json(
      { error: "query must be at least 3 characters." },
      { status: 400 }
    );
  }
  if (q.length > 500) {
    return NextResponse.json(
      { error: "query is too long." },
      { status: 400 }
    );
  }

  const searchQuery = `Buddhist temple meditation center Zen sangha ${q}`;
  const results = await webSearch(searchQuery, 10);

  const webBlock =
    results.length === 0
      ? "(No web results — Tavily search may be unavailable or returned nothing.)"
      : results
          .map(
            (r, i) =>
              `${i + 1}. ${r.title}\nURL: ${r.url}\n${r.content}`
          )
          .join("\n\n");

  const userMessage = `The traveler wrote:\n"${q}"\n\nWEB RESULTS:\n${webBlock}`;

  const anthropic = new Anthropic({ apiKey: key });

  let fullText = "";
  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2500,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userMessage }],
    });
    const textBlock = response.content.find((b) => b.type === "text");
    fullText =
      textBlock && textBlock.type === "text" ? textBlock.text : "";
  } catch (err) {
    console.error("[api/chat/go-temple]", err);
    return NextResponse.json(
      {
        error: "Could not complete recommendations.",
        detail:
          process.env.NODE_ENV === "development"
            ? (err as Error).message
            : undefined,
      },
      { status: 500 }
    );
  }

  const parsed = parsePlan(fullText);
  if (!parsed) {
    return NextResponse.json(
      { error: "Could not parse recommendations." },
      { status: 502 }
    );
  }

  const centers = filterCentersByAllowedUrls(parsed.centers, results);

  const plan: GoTemplePlan = {
    finalRecommendation: parsed.finalRecommendation,
    centers,
  };

  return NextResponse.json({
    query: q,
    plan,
    searchAvailable: results.length > 0,
  });
}
