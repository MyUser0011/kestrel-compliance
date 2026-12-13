import { NextResponse } from "next/server";
import { loadData } from "../../../lib/load-data";
import E from "../../../lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const d = await loadData();
    console.log(JSON.stringify({ route: "/api/data", source: process.env.EDGE_CONFIG ? "edge-config" : "local" }));
    const lines = d.log.map((r) => ({ id: r.id, kind: E.requestKind(r), internal: d.actors.some((a) => a.ip === r.ip), ts_wat: E.toWat(r.ts_utc) }));
    return NextResponse.json({ policy: d.policy, timeline: d.timeline, log: d.log, actors: d.actors, subjects: { subjects: d.subjects.subjects, minors_flagged: d.subjects.minors_flagged, snapshot_date: d.subjects.snapshot_date }, inventory: d.inventory, lines, titles: E.GROUND_TITLES });
  } catch (e) {
    console.log(JSON.stringify({ route: "/api/data", error: String(e.message) }));
    return NextResponse.json({ error: String(e.message) }, { status: 500 });
  }
}
