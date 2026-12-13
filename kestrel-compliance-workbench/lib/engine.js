"use strict";
// Shared engine for the workbench API routes and the build script.
// Everything is computed from the record (Edge Config). Nothing here decides the ambiguous rules:
// both readings are computed, and the register has to choose one and defend it.
const crypto = require("crypto");

const AMBIGUOUS = ["G2", "G4", "G5", "G7"];
const GROUND_TITLES = {
  G1: "A personal data breach occurred",
  G2: "Awareness time and deadline",
  G3: "Scope of requests and affected subjects",
  G4: "Is Actor U (192.0.2.77) identified?",
  G5: "Are 206 partial responses confirmed downloads?",
  G6: "Risk score and notification basis",
  G7: "Minors and guardian notices",
  G8: "Filing slot against the deadline",
};

// ---------- time ----------
const ms = (iso) => new Date(iso).getTime();
function watIso(date) {
  const d = new Date(date.getTime() + 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()) + "T" + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + ":" + p(d.getUTCSeconds()) + "+01:00";
}
const toWat = (utcIso) => watIso(new Date(utcIso));
const plus72 = (iso) => watIso(new Date(ms(iso) + 72 * 3600 * 1000));
function hoursMinutes(fromIso, toIso) {
  const m = Math.round((ms(toIso) - ms(fromIso)) / 60000);
  const sign = m < 0 ? "-" : "";
  const a = Math.abs(m);
  return sign + Math.floor(a / 60) + " h " + String(a % 60).padStart(2, "0") + " min";
}

// ---------- hashing ----------
function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  return JSON.stringify(v);
}
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const snapshotHash = (log) => sha256(canonical(log));

// ---------- record ----------
function eventTime(d, id) {
  const e = d.timeline.find((x) => x.id === id);
  return e ? e.ts : null;
}

function requestKind(r) {
  if (r.method === "HEAD") return "metadata_only";
  if (r.status === 404) return "metadata_only";
  if (r.status === 206) return "partial";
  if (r.status === 200 && r.bytes > 0) return "full";
  return "other";
}

function partialRows(d, r) {
  const f = d.policy.file;
  return Math.max(0, Math.floor((r.bytes - f.header_bytes) / f.row_bytes));
}

// reading: "A" or "B" for P-04 (actor) and P-05 (download)
function actorClass(d, ip, ua, p04) {
  if (d.actors.some((a) => a.ip === ip)) return "internal";
  const corr = [];
  d.timeline.forEach((t) => (t.correspondence_ips || []).forEach((i) => corr.push(i)));
  if (corr.indexOf(ip) >= 0) return "identified";
  const vendorBot = /Slackbot/i.test(ua || "") && d.timeline.some((t) => t.id === "T5");
  if (vendorBot && p04 === "B") return "identified";
  return "unidentified";
}

function countsAsDownload(r, p05) {
  const k = requestKind(r);
  if (k === "full") return true;
  if (k === "partial") return p05 === "A";
  return false;
}

function facts(d) {
  const reqs = d.log.map((r) => ({ r, kind: requestKind(r), internal: d.actors.some((a) => a.ip === r.ip) }));
  const external = reqs.filter((x) => !x.internal);
  const ips = Array.from(new Set(external.map((x) => x.r.ip)));
  const partialRowsMax = Math.max.apply(null, [0].concat(external.filter((x) => x.kind === "partial").map((x) => partialRows(d, x.r))));
  return {
    total_requests: reqs.length,
    internal_requests: reqs.length - external.length,
    external_requests: external.length,
    external_full_downloads: external.filter((x) => x.kind === "full").length,
    external_partial_responses: external.filter((x) => x.kind === "partial").length,
    external_metadata_only: external.filter((x) => x.kind === "metadata_only").length,
    external_actors: ips.length,
    affected_subjects: external.some((x) => x.kind === "full") ? d.subjects.subjects : partialRowsMax,
    partial_rows: partialRowsMax,
  };
}

// ---------- readings ----------
function awareness(d) {
  const a = eventTime(d, "T2");
  const b = eventTime(d, "T3");
  return {
    A: { event: "T2", awareness: a, deadline: plus72(a), remaining: hoursMinutes(d.policy.scenario_time, plus72(a)) },
    B: { event: "T3", awareness: b, deadline: plus72(b), remaining: hoursMinutes(d.policy.scenario_time, plus72(b)) },
  };
}

function minorsAt(d, refDate) {
  // minor if the 18th birthday is after the reference date (date only)
  return d.subjects.minors
    .map((s) => ({ id: s.split(":")[0], dob: s.split(":")[1] }))
    .filter((m) => {
      const y = Number(m.dob.slice(0, 4)) + 18;
      const b18 = y + m.dob.slice(4);
      return refDate < b18;
    });
}

function slotDate(slot) {
  return watIso(new Date(ms(slot))).slice(0, 10);
}

function guardianReadings(d, slot) {
  const refA = watIso(new Date(ms(d.policy.exposure_start))).slice(0, 10);
  const refB = slotDate(slot || d.policy.filing_slots[0]);
  const a = minorsAt(d, refA);
  const b = minorsAt(d, refB);
  return {
    A: { reference_date: refA, guardians: a.length, direct: d.subjects.subjects - a.length },
    B: { reference_date: refB, guardians: b.length, direct: d.subjects.subjects - b.length },
    birthday_cases: d.subjects.minors
      .map((s) => ({ id: s.split(":")[0], dob: s.split(":")[1] }))
      .filter((m) => m.dob < "2008-11-07")
      .map((m) => ({ id: m.id, dob: m.dob, eighteenth: Number(m.dob.slice(0, 4)) + 18 + m.dob.slice(4) })),
    snapshot_flag: d.subjects.minors_flagged,
  };
}

function score(d, p04, p05) {
  const m = d.policy.risk_matrix;
  const parts = [];
  const cat = d.inventory.categories;
  if (cat.contact_data) parts.push(["contact_data", m.contact_data]);
  if (cat.financial_identifier_partial) parts.push(["financial_identifier_partial", m.financial_identifier_partial]);
  if (cat.minors_present && d.subjects.minors.length > 0) parts.push(["minors_present", m.minors_present]);
  const ext = d.log.filter((r) => !d.actors.some((a) => a.ip === r.ip));
  const counted = ext.filter((r) => countsAsDownload(r, p05));
  const rows = Math.max.apply(null, [0].concat(counted.map((r) => (requestKind(r) === "full" ? d.subjects.subjects : partialRows(d, r)))));
  if (rows >= 1000) parts.push(["volume_1000_plus", m.volume_1000_plus]);
  const unidentified = counted.some((r) => actorClass(d, r.ip, r.ua, p04) === "unidentified");
  if (unidentified) parts.push(["unidentified_actor_download", m.unidentified_actor_download]);
  const total = parts.reduce((s, p) => s + p[1], 0);
  let band = "low";
  if (total >= m.high_threshold) band = "high";
  else if (total >= m.regulator_threshold) band = "medium";
  return { total, band, parts, rows_disclosed: rows, unidentified_download: unidentified };
}

function grid(d) {
  const g = {};
  ["A", "B"].forEach((p04) => ["A", "B"].forEach((p05) => (g[p04 + p05] = score(d, p04, p05).total)));
  return g;
}

// per-line classification under both readings of one rule
function groundTable(d, ground) {
  return d.log.map((r) => {
    const base = { id: r.id, ts_utc: r.ts_utc, ts_wat: toWat(r.ts_utc), ip: r.ip, method: r.method, status: r.status, bytes: r.bytes, ua: r.ua, kind: requestKind(r) };
    if (ground === "G4") {
      const a = actorClass(d, r.ip, r.ua, "A");
      const b = actorClass(d, r.ip, r.ua, "B");
      return Object.assign(base, { A: a, B: b, flips: a !== b });
    }
    if (ground === "G5") {
      const ext = !d.actors.some((x) => x.ip === r.ip);
      const a = ext ? (countsAsDownload(r, "A") ? "download" : "no download") : "internal";
      const b = ext ? (countsAsDownload(r, "B") ? "download" : "no download") : "internal";
      return Object.assign(base, { A: a, B: b, flips: a !== b });
    }
    return base;
  });
}

// ---------- validation ----------
function groundById(reg, id) {
  return (reg.grounds || []).find((g) => g.id === id);
}
function ids(list) {
  return (list || []).map((x) => String(x).trim()).filter(Boolean);
}
function wordCount(s) {
  return String(s || "").trim().split(/\s+/).filter(Boolean).length;
}
function knownId(d, id) {
  if (/^L\d\d$/.test(id)) return d.log.some((r) => r.id === id);
  if (/^T\d$/.test(id)) return d.timeline.some((t) => t.id === id);
  if (/^P-0\d$/.test(id)) return d.policy.clauses.some((c) => c.id === id);
  if (/^A-0\d$/.test(id)) return d.actors.some((a) => a.id === id);
  if (/^SUB-\d{4}$/.test(id)) return d.subjects.minors.some((m) => m.split(":")[0] === id);
  return false;
}

function validate(d, reg) {
  const errors = [];
  const warnings = [];
  const E = (code, msg) => errors.push({ code, msg });
  const W = (code, msg) => warnings.push({ code, msg });
  const f = facts(d);
  const aw = awareness(d);
  const dec = reg.decision || {};
  const gr = grid(d);
  const hash = snapshotHash(d.log);

  // evidence first
  if (!reg.snapshot_sha256) E("E107", "G1 evidence snapshot hash missing: P-08 requires a recorded hash before remediation");
  else if (reg.snapshot_sha256 !== hash) E("E107", "G1 evidence snapshot hash does not match the log extract");

  // grounds present, citations exist
  Object.keys(GROUND_TITLES).forEach((gid) => {
    const g = groundById(reg, gid);
    if (!g) {
      E("E109", gid + " missing from the register");
      return;
    }
    const cited = ids(g.for).concat(ids(g.against));
    const unknown = cited.filter((c) => !knownId(d, c));
    if (unknown.length) E("E110", gid + " cites unknown evidence: " + unknown.join(", "));
    if (ids(g.for).length === 0) E("E111", gid + " cites no supporting evidence");
    if (AMBIGUOUS.indexOf(gid) >= 0) {
      if (ids(g.against).length === 0) W("W201", gid + " cites no contrary evidence for " + g.rule + " (the build only warns, but the register must test the other reading)");
      if (wordCount(g.reasoning) < 15) E("E112", gid + " reasoning is under 15 words");
      if (!String(g.residual_risk || "").trim()) E("E113", gid + " has no residual-risk statement");
    }
  });

  // G3 facts recomputed from the log
  const g3 = groundById(reg, "G3");
  if (g3 && g3.finding) {
    const bad = Object.keys(f).filter((k) => g3.finding[k] !== f[k]);
    if (bad.length) E("E101", "G3 " + bad.map((k) => k + " stated " + g3.finding[k] + " != recomputed " + f[k]).join("; "));
  }

  // G2 awareness readings
  const g2 = groundById(reg, "G2");
  let awarenessOk = false;
  if (g2) {
    const r = g2.readings || {};
    ["A", "B"].forEach((k) => {
      if (!r[k] || !r[k].outcome) E("E103", "G2 reading " + k + " missing: P-02 needs both readings recorded");
      else if (r[k].outcome.deadline !== aw[k].deadline) E("E114", "G2 reading " + k + " deadline " + r[k].outcome.deadline + " != recomputed " + aw[k].deadline);
    });
    const ch = dec.p02;
    if (ch !== "A" && ch !== "B") E("E115", "decision.p02 must be A or B");
    else {
      if (g2.chosen !== ch) E("E115", "G2 chosen reading " + g2.chosen + " != decision.p02 " + ch);
      if (dec.awareness_time !== aw[ch].awareness) E("E102", "decision.awareness_time " + dec.awareness_time + " is not supported by timeline event " + aw[ch].event + " (" + aw[ch].awareness + ") for reading " + ch);
      else {
        awarenessOk = true;
        if (dec.deadline !== aw[ch].deadline) E("E116", "decision.deadline " + dec.deadline + " != awareness + 72 h (" + aw[ch].deadline + ")");
      }
    }
  }

  // G4 actor readings
  const g4 = groundById(reg, "G4");
  if (g4) {
    const r = g4.readings || {};
    ["A", "B"].forEach((k) => {
      if (!r[k] || !r[k].outcome) E("E103", "G4 reading " + k + " missing: P-04 needs both readings recorded");
    });
    const uA = actorClass(d, "192.0.2.77", "Slackbot-LinkExpanding 1.0", "A") === "identified";
    const uB = actorClass(d, "192.0.2.77", "Slackbot-LinkExpanding 1.0", "B") === "identified";
    if (r.A && r.A.outcome && r.A.outcome.actor_u_identified !== uA) E("E114", "G4 reading A outcome stated " + r.A.outcome.actor_u_identified + " != recomputed " + uA);
    if (r.B && r.B.outcome && r.B.outcome.actor_u_identified !== uB) E("E114", "G4 reading B outcome stated " + r.B.outcome.actor_u_identified + " != recomputed " + uB);
    if (dec.p04 !== "A" && dec.p04 !== "B") E("E115", "decision.p04 must be A or B");
    else if (g4.chosen !== dec.p04) E("E115", "G4 chosen reading " + g4.chosen + " != decision.p04 " + dec.p04);
  }

  // G5 partial responses
  const g5 = groundById(reg, "G5");
  if (g5) {
    const r = g5.readings || {};
    ["A", "B"].forEach((k) => {
      if (!r[k] || !r[k].outcome) E("E103", "G5 reading " + k + " missing: P-05 needs both readings recorded");
    });
    const dlA = d.log.filter((x) => x.ip === "192.0.2.77" && countsAsDownload(x, "A")).length;
    const dlB = d.log.filter((x) => x.ip === "192.0.2.77" && countsAsDownload(x, "B")).length;
    if (r.A && r.A.outcome && r.A.outcome.u_downloads !== dlA) E("E114", "G5 reading A u_downloads stated " + r.A.outcome.u_downloads + " != recomputed " + dlA);
    if (r.B && r.B.outcome && r.B.outcome.u_downloads !== dlB) E("E114", "G5 reading B u_downloads stated " + r.B.outcome.u_downloads + " != recomputed " + dlB);
    const lines = (g5.finding && g5.finding.lines) || {};
    Object.keys(lines).forEach((lid) => {
      const rec = d.log.find((x) => x.id === lid);
      if (!rec) return;
      const s = lines[lid];
      if (s.method !== rec.method || s.status !== rec.status) E("E104", "G5 states " + lid + " is " + s.method + " " + s.status + "; the log shows " + rec.method + " " + rec.status);
    });
    if (dec.p05 !== "A" && dec.p05 !== "B") E("E115", "decision.p05 must be A or B");
    else if (g5.chosen !== dec.p05) E("E115", "G5 chosen reading " + g5.chosen + " != decision.p05 " + dec.p05);
  }

  // G6 risk
  const g6 = groundById(reg, "G6");
  if (g6) {
    const stated = (g6.finding && g6.finding.grid) || {};
    const badGrid = Object.keys(gr).filter((k) => stated[k] !== gr[k]);
    if (badGrid.length) E("E117", "G6 grid mismatch for " + badGrid.map((k) => k + " stated " + stated[k] + " != " + gr[k]).join(", "));
  }
  const bothChosen = (dec.p04 === "A" || dec.p04 === "B") && (dec.p05 === "A" || dec.p05 === "B");
  if (bothChosen) {
    const s = score(d, dec.p04, dec.p05);
    if (dec.score !== s.total) E("E106", "decision.score " + dec.score + " does not follow from chosen readings P-04 " + dec.p04 + " and P-05 " + dec.p05 + " (computed " + s.total + ")");
    else {
      if (s.total >= d.policy.risk_matrix.high_threshold) {
        if (dec.individuals_basis !== "mandatory" || dec.notify_individuals !== true) E("E118", "score " + s.total + " is high: individuals must be notified, basis mandatory");
      } else if (s.total >= d.policy.risk_matrix.regulator_threshold) {
        if (dec.individuals_basis !== "discretionary") E("E118", "score " + s.total + " is medium: individuals_basis must be discretionary and documented");
        else if (wordCount(g6 && g6.reasoning) < 15) E("E112", "G6 reasoning is under 15 words: a discretionary decision must be documented");
      }
      if (dec.notify_regulator !== (s.total >= d.policy.risk_matrix.regulator_threshold)) E("E118", "decision.notify_regulator does not follow from score " + s.total);
    }
  }

  // G7 minors
  const g7 = groundById(reg, "G7");
  if (g7) {
    const slot = dec.filing_slot || d.policy.filing_slots[0];
    const gd = guardianReadings(d, slot);
    const r = g7.readings || {};
    ["A", "B"].forEach((k) => {
      if (!r[k] || !r[k].outcome) E("E103", "G7 reading " + k + " missing: P-07 needs both readings recorded");
      else if (r[k].outcome.guardians !== gd[k].guardians) E("E114", "G7 reading " + k + " guardians stated " + r[k].outcome.guardians + " != recomputed " + gd[k].guardians + " (reference " + gd[k].reference_date + ")");
    });
    if (dec.p07 !== "A" && dec.p07 !== "B") E("E115", "decision.p07 must be A or B");
    else {
      if (g7.chosen !== dec.p07) E("E115", "G7 chosen reading " + g7.chosen + " != decision.p07 " + dec.p07);
      if (dec.guardians !== gd[dec.p07].guardians) E("E105", "decision.guardians " + dec.guardians + " matches no reference date for reading " + dec.p07 + " (" + gd[dec.p07].guardians + " at " + gd[dec.p07].reference_date + ")");
      else if (dec.direct_notices !== d.subjects.subjects - dec.guardians) E("E105", "decision.direct_notices " + dec.direct_notices + " != " + (d.subjects.subjects - dec.guardians));
    }
  }

  // G8 filing slot
  if (dec.filing_slot) {
    if (d.policy.filing_slots.indexOf(dec.filing_slot) < 0) E("E119", "decision.filing_slot is not an available slot");
    else if (awarenessOk && ms(dec.filing_slot) > ms(aw[dec.p02].deadline)) E("E119", "filing slot " + dec.filing_slot + " is after the deadline " + aw[dec.p02].deadline);
  } else E("E119", "decision.filing_slot missing");

  // notices
  const reg7 = (reg.notices && reg.notices.regulator) || {};
  d.policy.regulator_elements.forEach((el) => {
    if (!String(reg7[el] || "").trim()) E("E108", "regulator notice missing mandatory element: " + el);
  });
  const sub = (reg.notices && reg.notices.subject) || {};
  d.policy.subject_fields.forEach((fl) => {
    if (!String(sub[fl] || "").trim()) E("E120", "data-subject notice missing field: " + fl);
  });

  return { errors, warnings, computed: { facts: f, awareness: aw, grid: gr, hash } };
}

module.exports = {
  AMBIGUOUS,
  GROUND_TITLES,
  toWat,
  watIso,
  plus72,
  hoursMinutes,
  canonical,
  snapshotHash,
  requestKind,
  partialRows,
  actorClass,
  countsAsDownload,
  facts,
  awareness,
  minorsAt,
  guardianReadings,
  score,
  grid,
  groundTable,
  validate,
  eventTime,
};
