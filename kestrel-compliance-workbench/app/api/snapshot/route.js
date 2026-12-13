import { NextResponse } from "next/server";
import { loadData } from "../../../lib/load-data";
import E from "../../../lib/engine";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const d = await loadData();
    const hash = E.snapshotHash(d.log);
    console.log(JSON.stringify({ route: "/api/snapshot", sha256: hash, lines: d.log.length }));
    return NextResponse.json({ sha256: hash, lines: d.log.length, taken_at: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: String(e.message) }, { status: 500 });
  }
}
