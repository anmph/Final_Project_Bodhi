import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { getSessionUserId } from "@/lib/apiAuth";
import { connectToDatabase } from "@/lib/mongodb";
import TravelTemple from "@/models/TravelTemple";

export async function GET() {
  const uid = await getSessionUserId();
  if (!uid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectToDatabase();
    const list = await TravelTemple.find({ userId: new Types.ObjectId(uid) })
      .sort({ savedAt: -1 })
      .select("name url savedAt locationHint")
      .lean();

    return NextResponse.json({
      entries: list.map((e) => ({
        id: String(e._id),
        name: e.name,
        url: e.url,
        savedAt: e.savedAt,
        locationHint: e.locationHint ?? "",
      })),
    });
  } catch (err) {
    console.error("[api/travel-temples] GET", err);
    return NextResponse.json(
      { error: "Could not load travel log." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const uid = await getSessionUserId();
  if (!uid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim() : "";
  const url = typeof b.url === "string" ? b.url.trim() : "";
  const locationHint =
    typeof b.locationHint === "string" ? b.locationHint.trim() : "";
  const synthesizedRating =
    typeof b.synthesizedRating === "string"
      ? b.synthesizedRating.trim()
      : "";
  const summary = typeof b.summary === "string" ? b.summary.trim() : "";
  const searchQuery =
    typeof b.searchQuery === "string" ? b.searchQuery.trim() : "";

  if (!name || name.length > 240) {
    return NextResponse.json(
      { error: "name is required (max 240 characters)." },
      { status: 400 }
    );
  }
  if (!url || url.length > 2048 || !/^https?:\/\//i.test(url)) {
    return NextResponse.json(
      { error: "A valid http(s) url is required." },
      { status: 400 }
    );
  }

  try {
    await connectToDatabase();
    const doc = await TravelTemple.create({
      userId: new Types.ObjectId(uid),
      name,
      url,
      locationHint,
      synthesizedRating,
      summary,
      searchQuery,
      savedAt: new Date(),
    });
    return NextResponse.json({
      ok: true,
      duplicate: false,
      id: String(doc._id),
    });
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? (err as { code: number }).code
        : 0;
    if (code === 11000) {
      await connectToDatabase();
      const existing = await TravelTemple.findOne({
        userId: new Types.ObjectId(uid),
        url,
      })
        .select("_id")
        .lean();
      return NextResponse.json({
        ok: true,
        duplicate: true,
        id: existing?._id ? String(existing._id) : undefined,
      });
    }
    console.error("[api/travel-temples] POST", err);
    return NextResponse.json(
      { error: "Could not save to travel log." },
      { status: 500 }
    );
  }
}
