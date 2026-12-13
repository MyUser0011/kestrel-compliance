import { NextResponse } from "next/server";
import { loadData } from "../../../lib/load-data";
import N from "../../../lib/notices";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { decision, measures } = await req.json();
    const d = await loadData();
    console.log(JSON.stringify({ route: "/api/notices", measures: measures || [] }));
    return NextResponse.json(N.buildNotices(d, decision, measures || []));
  } catch (e) {
    return NextResponse.json({ error: String(e.message) }, { status: 500 });
  }
}
