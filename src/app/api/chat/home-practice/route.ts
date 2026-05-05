import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { Types } from "mongoose";
import { getSessionUserId } from "@/lib/apiAuth";
import { connectToDatabase } from "@/lib/mongodb";
import PracticeLog from "@/models/PracticeLog";
import type {
  HomePracticeDay,
  HomePracticeInputs,
  HomePracticePlan,
} from "@/lib/homePracticePlan";

const SYSTEM_PROMPT = `You are a compassionate Buddhist practice mentor. Design a gentle, realistic 7-day home practice plan tailored to the practitioner's stated goal, experience, available daily minutes, preferred time of day, and tradition interest. Use plain, warm, respectful language — never preachy. Match the difficulty to their experience level. Match the energy of each day's practice to their preferred time of day (morning practices set intention, evening practices release the day, before-sleep practices favor body scan or metta). If their goal touches grief, sleep, or distress, weave in a soft note that practice complements but does not replace professional support when needed. Never give medical advice.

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

No prose outside JSON. No markdown fences. No keys other than those listed.`;

const GOALS = [
  "calm",
  "focus",
  "grief",
  "purpose",
  "sleep",
  "exploring",
  "other",
] as const;
type Goal = (typeof GOALS)[number];

const EXPERIENCE_LEVELS = [
  "new",
  "few_times",
  "somewhat_regular",
  "longtime",
] as const;
type Experience = (typeof EXPERIENCE_LEVELS)[number];

const MINUTES_PER_DAY = [5, 10, 20, 30] as const;
type MinutesPerDay = (typeof MINUTES_PER_DAY)[number];

const TIMES_OF_DAY = [
  "morning",
  "midday",
  "evening",
  "before_sleep",
  "flexible",
] as const;
type TimeOfDay = (typeof TIMES_OF_DAY)[number];

const TRADITIONS = [
  "any",
  "theravada",
  "mahayana",
  "vajrayana",
  "unsure",
] as const;
type Tradition = (typeof TRADITIONS)[number];

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fence ? fence[1].trim() : trimmed;
}

function parsePlanJson(raw: string): HomePracticePlan | null {
  const candidate = stripJsonFence(raw);
  let o: unknown;
  try {
    o = JSON.parse(candidate);
  } catch {
    return null;
  }
  if (!o || typeof o !== "object") return null;
  const r = o as Record<string, unknown>;
  if (typeof r.summary !== "string") return null;
  if (typeof r.dailyMinutes !== "number" || !Number.isFinite(r.dailyMinutes))
    return null;
  if (!Array.isArray(r.days)) return null;
  const days: HomePracticeDay[] = [];
  for (const item of r.days) {
    if (!item || typeof item !== "object") return null;
    const d = item as Record<string, unknown>;
    if (
      typeof d.day !== "number" ||
      typeof d.title !== "string" ||
      typeof d.practice !== "string" ||
      typeof d.intention !== "string"
    ) {
      return null;
    }
    days.push({
      day: d.day,
      title: d.title,
      practice: d.practice,
      intention: d.intention,
    });
  }
  if (!Array.isArray(r.nextSteps)) return null;
  const nextSteps: string[] = [];
  for (const s of r.nextSteps) {
    if (typeof s !== "string") return null;
    nextSteps.push(s);
  }
  return {
    summary: r.summary,
    dailyMinutes: r.dailyMinutes,
    days,
    nextSteps,
  };
}

function validateBody(body: unknown):
  | { ok: true; value: HomePracticeInputs }
  | { ok: false; message: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, message: "Request body must be a JSON object." };
  }
  const b = body as Record<string, unknown>;

  const goal = b.goal;
  if (typeof goal !== "string" || !GOALS.includes(goal as Goal)) {
    return { ok: false, message: "Invalid or missing goal." };
  }

  let goalOther: string | undefined;
  if (goal === "other") {
    const go = b.goalOther;
    if (typeof go !== "string" || !go.trim()) {
      return {
        ok: false,
        message: "goalOther is required when goal is \"other\".",
      };
    }
    goalOther = go.trim();
  }

  const experience = b.experience;
  if (
    typeof experience !== "string" ||
    !EXPERIENCE_LEVELS.includes(experience as Experience)
  ) {
    return { ok: false, message: "Invalid or missing experience." };
  }

  const minutesPerDay = b.minutesPerDay;
  if (
    typeof minutesPerDay !== "number" ||
    !MINUTES_PER_DAY.includes(minutesPerDay as MinutesPerDay)
  ) {
    return { ok: false, message: "Invalid or missing minutesPerDay." };
  }

  const timeOfDay = b.timeOfDay;
  if (
    typeof timeOfDay !== "string" ||
    !TIMES_OF_DAY.includes(timeOfDay as TimeOfDay)
  ) {
    return { ok: false, message: "Invalid or missing timeOfDay." };
  }

  const tradition = b.tradition;
  if (
    typeof tradition !== "string" ||
    !TRADITIONS.includes(tradition as Tradition)
  ) {
    return { ok: false, message: "Invalid or missing tradition." };
  }

  const value: HomePracticeInputs = {
    goal: goal as Goal,
    experience: experience as Experience,
    minutesPerDay: minutesPerDay as MinutesPerDay,
    timeOfDay: timeOfDay as TimeOfDay,
    tradition: tradition as Tradition,
  };
  if (goalOther !== undefined) {
    value.goalOther = goalOther;
  }
  return { ok: true, value };
}

function buildUserMessage(inputs: HomePracticeInputs): string {
  const lines: string[] = [
    `Practice goal: ${inputs.goal}`,
    `Experience level: ${inputs.experience}`,
    `Minutes available per day: ${inputs.minutesPerDay}`,
    `Preferred time of day for practice: ${inputs.timeOfDay}`,
    `Tradition interest: ${inputs.tradition}`,
  ];
  if (inputs.goal === "other" && inputs.goalOther) {
    lines.splice(1, 0, `Goal details: ${inputs.goalOther}`);
  }
  lines.push(
    "",
    "Respond with ONLY valid JSON as specified in your instructions — no other text."
  );
  return lines.join("\n");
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
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const validated = validateBody(body);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.message }, { status: 400 });
  }

  const inputs = validated.value;
  const anthropic = new Anthropic({ apiKey: key });

  let fullText = "";
  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1500,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: buildUserMessage(inputs),
        },
      ],
    });

    const textBlock = response.content.find((c) => c.type === "text");
    fullText =
      textBlock && textBlock.type === "text" ? textBlock.text : "";
  } catch (err) {
    console.error("[api/chat/home-practice]", err);
    return NextResponse.json(
      {
        error: "Request to the model failed.",
        detail:
          process.env.NODE_ENV === "development"
            ? (err as Error).message
            : undefined,
      },
      { status: 500 }
    );
  }

  const parsed = parsePlanJson(fullText);
  if (!parsed) {
    return NextResponse.json(
      { error: "Could not parse plan." },
      { status: 502 }
    );
  }

  try {
    await connectToDatabase();
    await PracticeLog.create({
      userId: new Types.ObjectId(uid),
      type: "home_practice",
      detail: parsed.summary,
      date: new Date(),
    });
  } catch (logErr) {
    console.error("[api/chat/home-practice] practice log save failed:", logErr);
  }

  const inputsEcho: HomePracticeInputs & { goalOther?: string } = {
    goal: inputs.goal,
    experience: inputs.experience,
    minutesPerDay: inputs.minutesPerDay,
    timeOfDay: inputs.timeOfDay,
    tradition: inputs.tradition,
  };
  if (inputs.goal === "other" && inputs.goalOther) {
    inputsEcho.goalOther = inputs.goalOther;
  }

  return NextResponse.json({
    inputs: inputsEcho,
    plan: parsed,
  });
}
