import pack from "../../generated/pack.json";

export const dynamic = "force-static";

export default function AdviceRegister() {
  if (!pack.grounds) {
    return (
      <main>
        <h1>Advice register</h1>
        <p>No register has been built for this deployment ({pack.reason || "skipped"}).</p>
      </main>
    );
  }
  const amb = ["G2", "G4", "G5", "G7"];
  return (
    <main>
      <h1>Advice register</h1>
      <p className="sub">{pack.policy_name}. Synthetic scenario, not legal advice. Evidence hash {pack.snapshot_sha256.slice(0, 16)}...</p>
      <p>Status: <b className={pack.status === "ready" ? "good" : "warn"}>{pack.status}</b></p>
      {pack.warnings.map((w, i) => (
        <p key={i} className="warn">{w.code}: {w.msg}</p>
      ))}
      {pack.grounds.map((g) => (
        <div className="card" key={g.id}>
          <div className="row"><b>{g.id}</b> <span>{pack.titles[g.id]}</span> <span className="pill">{g.rule}</span>{amb.indexOf(g.id) >= 0 && <span className="pill">chosen reading {g.chosen}</span>}</div>
          {g.readings && (
            <div className="grid2">
              {["A", "B"].map((k) => (
                <div key={k}><label>Reading {k}</label><div>{g.readings[k] && g.readings[k].summary}</div><pre>{JSON.stringify(g.readings[k] && g.readings[k].outcome)}</pre></div>
              ))}
            </div>
          )}
          {g.finding && <pre>{JSON.stringify(g.finding)}</pre>}
          <label>Evidence for / against</label>
          <div>{(g.for || []).join(", ")} / {(g.against || []).join(", ") || "none cited"}</div>
          <label>Reasoning</label><div>{g.reasoning}</div>
          <label>Residual risk</label><div>{g.residual_risk}</div>
        </div>
      ))}
      <div className="card">
        <b>Decision sensitivity (P-04 x P-05 score grid)</b>
        <table><tbody><tr><th></th><th>P-05 A (206 counts)</th><th>P-05 B (full body only)</th></tr>
          <tr><th>P-04 A (U unidentified)</th><td>{pack.grid.AA}</td><td>{pack.grid.AB}</td></tr>
          <tr><th>P-04 B (U identified)</th><td>{pack.grid.BA}</td><td>{pack.grid.BB}</td></tr></tbody></table>
      </div>
    </main>
  );
}
