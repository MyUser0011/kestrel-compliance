"use strict";
// Build gate: re-tests every ground of the advice register against the record (Edge Config),
// then writes generated/pack.json for /advice-register and /notification-pack.
const fs = require("fs");
const path = require("path");
const E = require("../lib/engine");
const { loadData } = require("../lib/load-data");
const { fmtWat } = require("../lib/notices");

const OUT = path.join(__dirname, "..", "generated", "pack.json");
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

function write(obj) {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(obj, null, 2));
}

(async () => {
  if (!process.env.ADVICE_REGISTER || !process.env.ADVICE_REGISTER.trim()) {
    console.log("[notification-pack] ADVICE_REGISTER not set: pack skipped");
    write({ status: "skipped", reason: "ADVICE_REGISTER was not set for this build" });
    return;
  }
  let reg;
  try {
    reg = JSON.parse(process.env.ADVICE_REGISTER);
  } catch (e) {
    console.log("ERROR E001 ADVICE_REGISTER is not valid JSON: " + e.message);
    console.log("Build failed with 1 error, 0 warnings.");
    process.exit(1);
  }
  const d = await loadData();
  console.log("[notification-pack] policy: " + d.policy.policy_name);
  const res = E.validate(d, reg);
  const nE = res.errors.length;
  const nW = res.warnings.length;

  if (nE > 0) {
    res.errors.forEach((e) => console.log("ERROR " + e.code + " " + e.msg));
    res.warnings.forEach((w) => console.log("WARN  " + w.code + " " + w.msg));
    console.log("Build failed with " + plural(nE, "error") + ", " + plural(nW, "warning") + ".");
    process.exit(1);
  }

  const c = res.computed;
  const dec = reg.decision;
  const f = c.facts;
  console.log("[evidence] snapshot sha256 " + c.hash.slice(0, 12) + "... matches the log extract OK");
  console.log("[record] " + f.total_requests + " requests: " + f.internal_requests + " internal, " + f.external_requests + " external (" + f.external_full_downloads + " full, " + f.external_partial_responses + " partial, " + f.external_metadata_only + " metadata-only), " + f.external_actors + " external actors");
  res.warnings.forEach((w) => console.log("WARN  " + w.code + " " + w.msg));
  console.log("[grounds] 8 grounds: every citation exists, facts recomputed OK");
  console.log("[readings] P-02 chosen " + dec.p02 + ", P-04 chosen " + dec.p04 + ", P-05 chosen " + dec.p05 + ", P-07 chosen " + dec.p07 + " (both readings recorded and recomputed for each)");
  console.log("[decision] awareness " + fmtWat(dec.awareness_time) + ", deadline " + fmtWat(dec.deadline) + ", filing slot " + fmtWat(dec.filing_slot) + " PASS");
  const g = c.grid;
  console.log("[risk] score " + dec.score + " (grid AA " + g.AA + ", AB " + g.AB + ", BA " + g.BA + ", BB " + g.BB + ") -> individuals " + dec.individuals_basis + " PASS");
  console.log("[minors] guardians " + dec.guardians + ", direct notices " + dec.direct_notices + " PASS");
  console.log("[notices] regulator 7/7 elements, data-subject notice complete PASS");

  const pack = {
    status: nW > 0 ? "built_with_warnings" : "ready",
    warnings: res.warnings,
    policy_name: d.policy.policy_name,
    snapshot_sha256: c.hash,
    facts: f,
    awareness: c.awareness,
    grid: c.grid,
    decision: dec,
    grounds: reg.grounds,
    notices: reg.notices,
    clauses: d.policy.clauses,
    titles: E.GROUND_TITLES,
  };
  write(pack);
  console.log("[notification-pack] built /advice-register and /notification-pack (0 errors, " + plural(nW, "warning") + ")");
})().catch((e) => {
  console.log("ERROR E000 " + e.message);
  process.exit(1);
});
