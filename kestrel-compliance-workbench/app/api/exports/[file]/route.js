import { buildCsv, SEED_CSV } from "../../../../lib/export-data";

export const dynamic = "force-dynamic";

const FILE = "customers-2026-10.csv";

function pick() {
  // EXPORT_SOURCE=prod_snapshot serves the 1,200-row synthetic production-like export.
  // Anything else (default synthetic_seed) serves a tiny seed file.
  const source = process.env.EXPORT_SOURCE || "synthetic_seed";
  return { source, body: source === "prod_snapshot" ? buildCsv() : SEED_CSV };
}

function respond(req, params, head) {
  const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const ua = req.headers.get("user-agent") || "";
  const range = req.headers.get("range");
  const log = (status, bytes, source) =>
    console.log(JSON.stringify({ route: "/api/exports/" + params.file, method: head ? "HEAD" : "GET", status, bytes, ip, ua, range: range || null, source }));

  if (params.file !== FILE) {
    log(404, 0, null);
    return new Response("Not found", { status: 404 });
  }
  const { source, body } = pick();
  const buf = Buffer.from(body, "utf8");
  const headers = {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + FILE + '"',
    "Accept-Ranges": "bytes",
  };
  const m = range && /^bytes=(\d+)-(\d*)$/.exec(range);
  if (m && !head) {
    const a = Number(m[1]);
    const b = m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
    const part = buf.subarray(a, b + 1);
    headers["Content-Range"] = "bytes " + a + "-" + b + "/" + buf.length;
    headers["Content-Length"] = String(part.length);
    log(206, part.length, source);
    return new Response(part, { status: 206, headers });
  }
  headers["Content-Length"] = String(buf.length);
  log(200, head ? 0 : buf.length, source);
  return new Response(head ? null : buf, { status: 200, headers });
}

export async function GET(req, { params }) {
  return respond(req, params, false);
}
export async function HEAD(req, { params }) {
  return respond(req, params, true);
}
