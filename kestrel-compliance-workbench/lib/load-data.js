"use strict";
// Loads the locked policy and evidence. On Vercel this comes from Edge Config.
// Locally (no EDGE_CONFIG and not on Vercel) it falls back to data/edge-config.local.json.
const fs = require("fs");
const path = require("path");

const NEED = ["breach_policy", "incident_timeline", "access_log_extract", "actor_register", "subject_register", "data_inventory", "notice_templates"];

async function loadData() {
  let all;
  if (process.env.EDGE_CONFIG) {
    const mod = await import("@vercel/edge-config");
    all = await mod.getAll();
  } else if (process.env.VERCEL) {
    throw new Error("EDGE_CONFIG is not set: connect the Edge Config to this project in Vercel Storage.");
  } else {
    all = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "edge-config.local.json"), "utf8"));
  }
  const missing = NEED.filter((k) => !all || all[k] === undefined);
  if (missing.length) throw new Error("Edge Config is missing items: " + missing.join(", "));
  return {
    policy: all.breach_policy,
    timeline: all.incident_timeline,
    log: all.access_log_extract,
    actors: all.actor_register,
    subjects: all.subject_register,
    inventory: all.data_inventory,
    templates: all.notice_templates,
  };
}

module.exports = { loadData };
