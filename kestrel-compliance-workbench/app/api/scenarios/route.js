import { NextResponse } from "next/server";
import { loadData } from "../../../lib/load-data";
import E from "../../../lib/engine";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { p02, p04, p05, p07, slot } = await req.json();
    const d = await loadData();
    const aw = E.awareness(d);
    const grid = E.grid(d);
    const chosen = {};
    if ((p02 === "A" || p02 === "B") && (p04 === "A" || p04 === "B") && (p05 === "A" || p05 === "B") && (p07 === "A" || p07 === "B")) {
      const s = E.score(d, p04, p05);
      const gd = E.guardianReadings(d, slot || d.policy.filing_slots[0]);
      Object.assign(chosen, {
        p02, p04, p05, p07,
        awareness_time: aw[p02].awareness,
        deadline: aw[p02].deadline,
        score: s.total,
        band: s.band,
        score_parts: s.parts,
        notify_regulator: s.total >= d.policy.risk_matrix.regulator_threshold,
        individuals_basis: s.total >= d.policy.risk_matrix.high_threshold ? "mandatory" : "discretionary",
        guardians: gd[p07].guardians,
        direct_notices: gd[p07].direct,
        filing_slot: slot || d.policy.filing_slots[0],
        filing_on_time: new Date(slot || d.policy.filing_slots[0]).getTime() <= new Date(aw[p02].deadline).getTime(),
      });
    }
    console.log(JSON.stringify({ route: "/api/scenarios", choice: [p02, p04, p05, p07].join(""), score: chosen.score || null }));
    return NextResponse.json({ grid, chosen });
  } catch (e) {
    return NextResponse.json({ error: String(e.message) }, { status: 500 });
  }
}
