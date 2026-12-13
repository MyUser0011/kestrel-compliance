"use client";
import { useEffect, useState } from "react";
import draft from "../data/advice-register.draft.json";

const TABS = ["Evidence", "Log explorer", "Ground tester", "Register", "Scenarios", "Notices"];
const AMB = ["G2", "G4", "G5", "G7"];
const GROUNDS = ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"];
const MEASURES = [
  ["evidence_snapshot", "Evidence preserved with a hash"],
  ["protection_standard", "Preview protection set to Standard"],
  ["export_source_synthetic", "Export source changed to synthetic seed"],
  ["link_removed", "Preview link removed from internal documents"],
  ["access_review", "Access review opened"],
];
const clone = (o) => JSON.parse(JSON.stringify(o));

async function api(url, body) {
  const r = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "request failed");
  return j;
}

export default function Page() {
  const [tab, setTab] = useState("Evidence");
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [reg, setReg] = useState(() => clone(draft));
  const [snap, setSnap] = useState(null);
  const [tags, setTags] = useState({});
  const [tagResult, setTagResult] = useState("");
  const [gsel, setGsel] = useState("G2");
  const [gres, setGres] = useState(null);
  const [scen, setScen] = useState(null);
  const [exportText, setExportText] = useState("");
  const [facts, setFacts] = useState(null);
  const [okMsg, setOkMsg] = useState("");

  useEffect(() => {
    api("/api/data").then(setD).catch((e) => setErr(String(e.message)));
  }, []);

  const fail = (e) => setErr(String(e.message || e));
  const upd = (fn) => setReg((prev) => { const n = clone(prev); fn(n); return n; });
  const ground = (id) => reg.grounds.find((g) => g.id === id);

  async function takeSnapshot() {
    try {
      const s = await api("/api/snapshot", {});
      setSnap(s);
      upd((n) => { n.snapshot_sha256 = s.sha256; });
      setErr("");
    } catch (e) { fail(e); }
  }

  function checkTags() {
    const want = (l) => (l.internal ? "internal" : l.kind === "full" ? "full download" : l.kind === "partial" ? "partial (206)" : "metadata only");
    const wrong = d.lines.filter((l) => tags[l.id] && tags[l.id] !== want(l)).map((l) => l.id);
    const missing = d.lines.filter((l) => !tags[l.id]).length;
    setTagResult(missing ? missing + " lines not tagged yet." : wrong.length ? "Check these lines again: " + wrong.join(", ") : "All 14 tags match the classification.");
  }

  async function testGround() {
    try { setGres(await api("/api/ground", { ground: gsel })); setErr(""); } catch (e) { setGres(null); fail(e); }
  }

  async function loadComputed() {
    try {
      const f = await api("/api/facts");
      setFacts(f);
      const slot = reg.decision.filing_slot || d.policy.filing_slots[0];
      const g7 = await api("/api/ground", { ground: "G7", slot });
      upd((n) => {
        const G = (id) => n.grounds.find((g) => g.id === id);
        const keepSummary = (g, k, text) => { g.readings = g.readings || {}; g.readings[k] = g.readings[k] || {}; if (!g.readings[k].summary) g.readings[k].summary = text; };
        const g2 = G("G2"); g2.readings = g2.readings || {};
        ["A", "B"].forEach((k) => { keepSummary(g2, k, k === "A" ? "Aware at the researcher's email." : "Aware when the logs confirmed it."); g2.readings[k].outcome = { awareness: f.awareness[k].awareness, deadline: f.awareness[k].deadline }; });
        const g4 = G("G4");
        ["A", "B"].forEach((k) => { keepSummary(g4, k, k === "A" ? "Actor U is unidentified." : "Actor U is an identified vendor bot."); g4.readings[k].outcome = { actor_u_identified: k === "B" }; });
        const g5 = G("G5");
        ["A", "B"].forEach((k) => { keepSummary(g5, k, k === "A" ? "A 206 response counts as a download." : "Only a complete body counts."); g5.readings[k].outcome = { u_downloads: k === "A" ? 2 : 0 }; });
        g5.finding = { lines: {} };
        d.log.filter((r) => r.ip === "192.0.2.77").forEach((r) => { g5.finding.lines[r.id] = { method: r.method, status: r.status }; });
        const g7n = G("G7");
        ["A", "B"].forEach((k) => { keepSummary(g7n, k, k === "A" ? "Relevant date is the exposure start." : "Relevant date is the notification date."); g7n.readings[k].outcome = { reference_date: g7.guardians[k].reference_date, guardians: g7.guardians[k].guardians }; });
        G("G3").finding = Object.assign({}, f.facts);
        G("G6").finding = { grid: f.grid };
        G("G8").finding = { filing_slot: slot };
      });
      setOkMsg("Computed readings, facts and grid loaded. Choose a reading for each ambiguous ground.");
      setErr("");
    } catch (e) { fail(e); }
  }

  async function applyDecision() {
    try {
      const c = (id) => ground(id).chosen;
      const r = await api("/api/scenarios", { p02: c("G2"), p04: c("G4"), p05: c("G5"), p07: c("G7"), slot: reg.decision.filing_slot });
      if (!r.chosen.p02) throw new Error("Choose A or B for G2, G4, G5 and G7 first.");
      upd((n) => {
        const k = r.chosen;
        n.decision = { p02: k.p02, p04: k.p04, p05: k.p05, p07: k.p07, awareness_time: k.awareness_time, deadline: k.deadline, score: k.score, notify_regulator: k.notify_regulator, notify_individuals: true, individuals_basis: k.individuals_basis, guardians: k.guardians, direct_notices: k.direct_notices, filing_slot: k.filing_slot };
      });
      setScen(r);
      setOkMsg("Decision recalculated from the chosen readings.");
      setErr("");
    } catch (e) { fail(e); }
  }

  async function runScenarios() {
    try {
      const c = (id) => ground(id).chosen;
      setScen(await api("/api/scenarios", { p02: c("G2"), p04: c("G4"), p05: c("G5"), p07: c("G7"), slot: reg.decision.filing_slot }));
      setErr("");
    } catch (e) { fail(e); }
  }

  async function buildNotices() {
    try {
      const measures = reg.notices.measures || [];
      const n = await api("/api/notices", { decision: reg.decision, measures });
      upd((r) => { r.notices.regulator = n.regulator; r.notices.subject = n.subject; });
      setErr("");
    } catch (e) { fail(e); }
  }

  function toggleMeasure(id) {
    upd((n) => {
      const m = n.notices.measures || [];
      n.notices.measures = m.indexOf(id) >= 0 ? m.filter((x) => x !== id) : m.concat(id);
    });
  }

  function doExport() {
    const text = JSON.stringify(reg, null, 2);
    setExportText(text);
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  }

  if (err && !d) return <main><h1>Compliance workbench</h1><p className="bad">{err}</p></main>;
  if (!d) return <main><p>Loading the record...</p></main>;
  const pol = d.policy;

  return (
    <div>
      <header>
        <div><h1>Kestrel Pay compliance workbench</h1><div className="sub">Simulated scenario, synthetic data, not legal advice. {pol.policy_name}. Scenario time Thu 5 Nov 2026 09:00 WAT.</div></div>
        <button className="primary" onClick={doExport}>Export register</button>
      </header>
      <nav>{TABS.map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>)}</nav>
      <main>
        {err && <p className="bad">{err}</p>}
        {okMsg && <p className="good">{okMsg}</p>}
        {exportText && (
          <div className="card"><b>Register JSON (copied to the clipboard)</b>
            <textarea style={{ minHeight: 160 }} readOnly value={exportText} onFocus={(e) => e.target.select()} />
            <button onClick={() => setExportText("")}>Close</button></div>
        )}

        {tab === "Evidence" && (
          <div>
            <h2>Evidence snapshot (P-08)</h2>
            <p>Take the snapshot before any change on Vercel. The hash covers the 14-line access log extract. The build checks that the register hash still matches.</p>
            <button className="primary" onClick={takeSnapshot}>Take snapshot</button>
            {snap && <div className="card"><div>Hash (SHA-256): <code>{snap.sha256}</code></div><div className="sub">{snap.lines} log lines, taken {snap.taken_at}</div></div>}
            <div className="card"><b>Register hash now</b><pre>{reg.snapshot_sha256 || "(empty)"}</pre></div>
            <h2>Policy clauses</h2>
            {pol.clauses.map((c) => (
              <div className="card" key={c.id}><b>{c.id}</b> {c.title} {c.ambiguous && <span className="pill warn">two readings</span>}<div>{c.text}</div></div>
            ))}
            <h2>Timeline</h2>
            <table><tbody>{d.timeline.map((t) => <tr key={t.id}><td><b>{t.id}</b></td><td>{t.ts}</td><td style={{ whiteSpace: "normal" }}>{t.text}</td></tr>)}</tbody></table>
          </div>
        )}

        {tab === "Log explorer" && (
          <div>
            <h2>Access log extract (UTC, with WAT)</h2>
            <p>Tag every request, then check your tags. The security note says 3 external requests.</p>
            <table>
              <thead><tr><th>ID</th><th>UTC</th><th>WAT</th><th>IP</th><th>Method</th><th>Status</th><th>Bytes</th><th>Range</th><th>User agent</th><th>Path</th><th>Your tag</th></tr></thead>
              <tbody>{d.log.map((r, i) => (
                <tr key={r.id}><td><b>{r.id}</b></td><td>{r.ts_utc}</td><td>{d.lines[i].ts_wat}</td><td>{r.ip}</td><td>{r.method}</td><td>{r.status}</td><td>{r.bytes}</td><td>{r.range || ""}</td><td>{r.ua}</td><td>{r.path || "customers-2026-10.csv"}</td>
                  <td><select value={tags[r.id] || ""} onChange={(e) => setTags({ ...tags, [r.id]: e.target.value })}><option value="">tag...</option><option>internal</option><option>metadata only</option><option>partial (206)</option><option>full download</option></select></td></tr>
              ))}</tbody>
            </table>
            <div className="row" style={{ marginTop: 8 }}><button className="primary" onClick={checkTags}>Check my tags</button><span>{tagResult}</span></div>
            <h3>Actor register</h3>
            <table><tbody>{d.actors.map((a) => <tr key={a.id}><td>{a.id}</td><td>{a.ip}</td><td>{a.name}</td></tr>)}</tbody></table>
          </div>
        )}

        {tab === "Ground tester" && (
          <div>
            <h2>Ground tester</h2>
            <p>Pick a ground with two readings and run it. Lines that change class between Reading A and Reading B are highlighted.</p>
            <div className="row">
              <select style={{ width: 360 }} value={gsel} onChange={(e) => { setGsel(e.target.value); setGres(null); }}>
                {AMB.map((g) => <option key={g} value={g}>{g}: {d.titles[g]}</option>)}
              </select>
              <button className="primary" onClick={testGround}>Test ground</button>
            </div>
            {gres && gres.ground === "G2" && (
              <div className="grid2">
                {["A", "B"].map((k) => (
                  <div className="card" key={k}><b>Reading {k}</b> (timeline {gres.awareness[k].event})
                    <div>Aware: {gres.awareness[k].awareness}</div><div>Deadline: {gres.awareness[k].deadline}</div><div>Remaining at scenario time: {gres.awareness[k].remaining}</div>
                    {gres.slots.map((s) => <div key={s.slot}>Slot {s.slot_wat}: <b className={s[k] === "LATE" ? "bad" : "good"}>{s[k]}</b></div>)}
                  </div>
                ))}
              </div>
            )}
            {gres && (gres.ground === "G4" || gres.ground === "G5") && (
              <div>
                <p>Lines that flip: <b>{gres.flips.join(", ") || "none"}</b></p>
                <table><thead><tr><th>ID</th><th>WAT</th><th>IP</th><th>Method</th><th>Status</th><th>Bytes</th><th>User agent</th><th>Reading A</th><th>Reading B</th></tr></thead>
                  <tbody>{gres.table.map((r) => <tr key={r.id} className={r.flips ? "flip" : ""}><td><b>{r.id}</b></td><td>{r.ts_wat}</td><td>{r.ip}</td><td>{r.method}</td><td>{r.status}</td><td>{r.bytes}</td><td>{r.ua}</td><td>{r.A}</td><td>{r.B}</td></tr>)}</tbody></table>
              </div>
            )}
            {gres && gres.ground === "G7" && (
              <div>
                <div className="grid2">
                  {["A", "B"].map((k) => (
                    <div className="card" key={k}><b>Reading {k}</b>
                      <div>Reference date: {gres.guardians[k].reference_date}</div><div>Guardian notices: <b>{gres.guardians[k].guardians}</b></div><div>Direct notices: {gres.guardians[k].direct}</div>
                    </div>
                  ))}
                </div>
                <p>The 31 Oct snapshot flag says {gres.guardians.snapshot_flag} minors. People turning 18 during the week:</p>
                <table><tbody>{gres.guardians.birthday_cases.map((b) => <tr key={b.id}><td>{b.id}</td><td>born {b.dob}</td><td>18 on {b.eighteenth}</td></tr>)}</tbody></table>
              </div>
            )}
          </div>
        )}

        {tab === "Register" && (
          <div>
            <h2>Advice register</h2>
            <div className="row">
              <button onClick={loadComputed}>Load computed readings, facts and grid</button>
              <button className="primary" onClick={applyDecision}>Apply chosen readings to the decision</button>
            </div>
            {GROUNDS.map((id) => {
              const g = ground(id);
              if (!g) return <div className="card bad" key={id}>{id} is missing from the register.</div>;
              const amb = AMB.indexOf(id) >= 0;
              return (
                <div className="card" key={id}>
                  <div className="row"><b>{id}</b><span>{d.titles[id]}</span><span className="pill">{g.rule}</span></div>
                  {amb && (
                    <div className="grid2">
                      {["A", "B"].map((k) => (
                        <div key={k}><label>Reading {k}</label>
                          {g.readings && g.readings[k] ? <div><div>{g.readings[k].summary}</div><pre>{JSON.stringify(g.readings[k].outcome)}</pre></div> : <div className="bad">not recorded</div>}
                          <label><input type="radio" name={"ch" + id} checked={g.chosen === k} onChange={() => upd((n) => { n.grounds.find((x) => x.id === id).chosen = k; })} /> choose {k}</label>
                        </div>
                      ))}
                    </div>
                  )}
                  {g.finding && <div><label>Finding</label><pre>{JSON.stringify(g.finding)}</pre></div>}
                  <label>Evidence for (IDs, comma separated)</label>
                  <input type="text" value={(g.for || []).join(", ")} onChange={(e) => upd((n) => { n.grounds.find((x) => x.id === id).for = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); })} />
                  <label>Evidence against</label>
                  <input type="text" value={(g.against || []).join(", ")} onChange={(e) => upd((n) => { n.grounds.find((x) => x.id === id).against = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); })} />
                  <label>Reasoning</label>
                  <textarea value={g.reasoning || ""} onChange={(e) => upd((n) => { n.grounds.find((x) => x.id === id).reasoning = e.target.value; })} />
                  <label>Residual risk</label>
                  <textarea value={g.residual_risk || ""} onChange={(e) => upd((n) => { n.grounds.find((x) => x.id === id).residual_risk = e.target.value; })} />
                </div>
              );
            })}
            <div className="card"><b>Decision</b><pre>{JSON.stringify(reg.decision, null, 2)}</pre></div>
          </div>
        )}

        {tab === "Scenarios" && (
          <div>
            <h2>Scenario grid</h2>
            <button className="primary" onClick={runScenarios}>Run scenarios</button>
            {scen && (
              <div>
                <table><thead><tr><th></th><th>P-05 A: 206 counts</th><th>P-05 B: full body only</th></tr></thead>
                  <tbody><tr><th>P-04 A: U unidentified</th><td className={scen.grid.AA >= 6 ? "bad" : ""}>{scen.grid.AA}</td><td>{scen.grid.AB}</td></tr>
                    <tr><th>P-04 B: U identified</th><td>{scen.grid.BA}</td><td>{scen.grid.BB}</td></tr></tbody></table>
                <p className="sub">6 or more: individuals mandatory. 3 to 5: regulator notified, individuals by documented counsel decision.</p>
                {scen.chosen.p02 && (
                  <div className="card"><b>Your chosen readings: P-02 {scen.chosen.p02}, P-04 {scen.chosen.p04}, P-05 {scen.chosen.p05}, P-07 {scen.chosen.p07}</b>
                    <div>Score {scen.chosen.score} ({scen.chosen.band}); individuals {scen.chosen.individuals_basis}</div>
                    <div>Deadline {scen.chosen.deadline}</div>
                    <div>Guardians {scen.chosen.guardians}, direct notices {scen.chosen.direct_notices}</div>
                    <div>Filing slot {scen.chosen.filing_slot}: <b className={scen.chosen.filing_on_time ? "good" : "bad"}>{scen.chosen.filing_on_time ? "on time" : "LATE"}</b></div>
                    <div>Score parts: {scen.chosen.score_parts.map((p) => p[0] + " " + p[1]).join(", ")}</div>
                  </div>
                )}
              </div>
            )}
            <div className="card"><label>Filing slot</label>
              <select value={reg.decision.filing_slot || ""} onChange={(e) => upd((n) => { n.decision.filing_slot = e.target.value; })}>
                {pol.filing_slots.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <div className="sub">After changing the slot, apply the chosen readings again on the Register tab.</div></div>
          </div>
        )}

        {tab === "Notices" && (
          <div>
            <h2>Notice builder</h2>
            <p>Select the measures actually taken, then build the notices from the templates and your decision.</p>
            <div className="card">{MEASURES.map(([id, label]) => (
              <label key={id} style={{ color: "inherit", fontSize: 14 }}><input type="checkbox" checked={(reg.notices.measures || []).indexOf(id) >= 0} onChange={() => toggleMeasure(id)} /> {label}</label>
            ))}</div>
            <button className="primary" onClick={buildNotices}>Build notices</button>
            <h3>Regulator notice (seven mandatory elements)</h3>
            {pol.regulator_elements.map((el) => {
              const v = (reg.notices.regulator || {})[el] || "";
              return (<div className="card" key={el}><div className="row"><b>{el}</b> <span className={v.trim() ? "good" : "bad"}>{v.trim() ? "present" : "MISSING"}</span></div>
                <textarea value={v} onChange={(e) => upd((n) => { n.notices.regulator[el] = e.target.value; })} /></div>);
            })}
            <h3>Data-subject notice</h3>
            {pol.regulator_elements.length && ["what_happened", "data_involved", "what_we_did", "what_you_can_do", "contact"].map((fl) => {
              const v = (reg.notices.subject || {})[fl] || "";
              return (<div className="card" key={fl}><div className="row"><b>{fl}</b> <span className={v.trim() ? "good" : "bad"}>{v.trim() ? "present" : "MISSING"}</span></div>
                <textarea value={v} onChange={(e) => upd((n) => { n.notices.subject[fl] = e.target.value; })} /></div>);
            })}
          </div>
        )}
      </main>
    </div>
  );
}
