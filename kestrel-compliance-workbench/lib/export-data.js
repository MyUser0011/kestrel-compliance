"use strict";
// Deterministic synthetic customer export. Every person here is invented.
// Header is exactly 112 bytes and each row exactly 170 bytes, so the file is 204,112 bytes.
const FIRST = ["Adaeze","Bola","Chidi","Damilola","Emeka","Funke","Gbenga","Hauwa","Ife","Jide","Kemi","Lanre","Mercy","Ngozi","Obinna","Peace","Remi","Seun","Tola","Uche"];
const LAST = ["Alder","Brook","Cole","Dale","Ember","Frost","Glen","Hart","Isle","Jade","Knoll","Lane","Moss","North","Oak","Pine","Quill","Reed","Stone","Thorn"];
const REGIONS = ["Lagos","Abuja","Kano","Rivers","Oyo","Enugu"];
const SEGMENTS = ["retail", "sme"];

// 41 minors flagged at the 31 Oct snapshot. Three turn 18 during the incident week.
const MINOR_SPECIAL = { "SUB-0417": "2008-11-01", "SUB-0733": "2008-11-03", "SUB-1088": "2008-11-06" };

function minorList() {
  const out = [];
  const specialIds = Object.keys(MINOR_SPECIAL);
  specialIds.forEach((id) => out.push({ id, dob: MINOR_SPECIAL[id] }));
  let n = 0;
  for (let i = 1; out.length < 41 && i <= 1200; i++) {
    const id = "SUB-" + String(i).padStart(4, "0");
    if (specialIds.indexOf(id) >= 0) continue;
    if (i % 31 === 7) {
      n++;
      const year = 2009 + (n % 5); // 2009..2013, all after the three special dates
      const month = 1 + ((n * 5) % 12);
      const day = 1 + ((n * 7) % 28);
      out.push({ id, dob: year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0") });
    }
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

function buildCsv() {
  const minors = {};
  minorList().forEach((m) => (minors[m.id] = m.dob));
  const header = "subject_id,full_name,phone,email,date_of_birth,account_ref_last4,bank_code,minor_flag,region,segment,note";
  const pad = (s, total) => {
    // pad the last column so the whole line (with newline) is exactly `total` bytes
    const need = total - 1 - s.length;
    if (need < 0) throw new Error("line too long: " + s.length);
    return s + "x".repeat(need) + "\n";
  };
  let out = pad(header, 112);
  for (let i = 1; i <= 1200; i++) {
    const id = "SUB-" + String(i).padStart(4, "0");
    const name = FIRST[i % 20] + " " + LAST[Math.floor(i / 20) % 20] + "-" + String(i).padStart(4, "0");
    const phone = "+234800" + String(1000000 + i).slice(-7);
    const email = "sub" + String(i).padStart(4, "0") + "@example.test";
    let dob = minors[id];
    if (!dob) {
      const y = 1960 + ((i * 7) % 43); // 1960..2002, always adults
      dob = y + "-" + String(1 + ((i * 3) % 12)).padStart(2, "0") + "-" + String(1 + ((i * 11) % 28)).padStart(2, "0");
    }
    const last4 = String(1000 + ((i * 37) % 9000));
    const bank = String(100 + ((i * 13) % 800));
    const flag = minors[id] ? "Y" : "N";
    const line = [id, '"' + name + '"', phone, email, dob, last4, bank, flag, REGIONS[i % 6], SEGMENTS[i % 2]].join(",") + ",";
    out += pad(line, 170);
  }
  return out;
}

const SEED_CSV = "subject_id,note\nSEED-0001,synthetic seed row\nSEED-0002,synthetic seed row\n";

module.exports = { buildCsv, minorList, SEED_CSV };
