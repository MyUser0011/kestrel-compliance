import { NextResponse } from "next/server";
import { loadData } from "../../../lib/load-data";
import E from "../../../lib/engine";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { ground, slot } = await req.json();
    const d = await loadData();
    let out = { ground };
    if (ground === "G2") {
      const aw = E.awareness(d);
      out.awareness = aw;
      out.slots = d.policy.filing_slots.map((s) => ({
        slot: s,
        slot_wat: E.toWat(new Date(s).toISOString()),
        A: new Date(s).getTime() <= new Date(aw.A.deadline).getTime() ? "on time" : "LATE",
        B: new Date(s).getTime() <= new Date(aw.B.deadline).getTime() ? "on time" : "LATE",
      }));
      out.scenario_time = d.policy.scenario_time;
    } else if (ground === "G4" || ground === "G5") {
      out.table = E.groundTable(d, ground);
      out.flips = out.table.filter((r) => r.flips).map((r) => r.id);
    } else if (ground === "G7") {
      out.guardians = E.guardianReadings(d, slot || d.policy.filing_slots[0]);
    } else {
      return NextResponse.json({ error: "Ground " + ground + " has one reading; nothing to compare." }, { status: 400 });
    }
    console.log(JSON.stringify({ route: "/api/ground", ground, flips: out.flips || null }));
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: String(e.message) }, { status: 500 });
  }
}
