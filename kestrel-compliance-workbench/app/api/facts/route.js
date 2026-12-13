import { NextResponse } from "next/server";
import { loadData } from "../../../lib/load-data";
import E from "../../../lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const d = await loadData();
    const f = E.facts(d);
    const aw = E.awareness(d);
    const gd = E.guardianReadings(d, d.policy.filing_slots[0]);
    const grid = E.grid(d);
    console.log(JSON.stringify({ route: "/api/facts", facts: f }));
    return NextResponse.json({ facts: f, awareness: aw, grid, guardians: gd });
  } catch (e) {
    return NextResponse.json({ error: String(e.message) }, { status: 500 });
  }
}
