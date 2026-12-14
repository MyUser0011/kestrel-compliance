"use strict";
// Fills  the notice templates from the register decision. The build re-checks that every mandatory element is present.
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const MEASURE_TEXT = {
  evidence_snapshot: "Evidence preserved with a recorded hash before any change.",
  protection_standard: "Preview deployment protection set to Standard.",
  export_source_synthetic: "Export data source changed from a production snapshot to synthetic seed data.",
  link_removed: "Preview link removed from internal documents.",
  access_review: "Access review opened for preview deployments.",
};
const MEASURE_IDS = Object.keys(MEASURE_TEXT);

function fmtWat(iso) {
  const d = new Date(new Date(iso).getTime() + 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + " WAT";
}

function fill(tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

function buildNotices(d, dec, measures) {
  const band = dec.score >= d.policy.risk_matrix.high_threshold ? "high" : dec.score >= d.policy.risk_matrix.regulator_threshold ? "medium" : "low";
  const measuresText = (measures || []).map((m) => MEASURE_TEXT[m]).filter(Boolean).join(" ");
  const vars = {
    awareness_date: dec.awareness_time ? fmtWat(dec.awareness_time) : "",
    awareness: dec.awareness_time ? fmtWat(dec.awareness_time) : "",
    window_start: fmtWat(d.policy.exposure_start),
    researcher_text: "An external researcher downloaded the full file; the logs show two full downloads from the same address, and the researcher reported one.",
    partial_text:
      dec.p04 === "B"
        ? "Two partial responses (about 192 rows) were also served to a vendor link-preview bot."
        : "Two partial responses (about 192 rows) were also served to an unidentified automated fetcher.",
    subjects: d.subjects.subjects,
    guardians: dec.guardians,
    score: dec.score,
    band,
    filing_slot: dec.filing_slot ? fmtWat(dec.filing_slot) : "",
    deadline: dec.deadline ? fmtWat(dec.deadline) : "",
    measures_text: measuresText,
  };
  const out = { regulator: {}, subject: {} };
  Object.keys(d.templates.regulator).forEach((k) => (out.regulator[k] = fill(d.templates.regulator[k], vars).trim()));
  Object.keys(d.templates.subject).forEach((k) => (out.subject[k] = fill(d.templates.subject[k], vars).trim()));
  return out;
}

module.exports = { MEASURE_TEXT, MEASURE_IDS, fmtWat, buildNotices };
