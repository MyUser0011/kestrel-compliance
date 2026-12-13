import pack from "../../generated/pack.json";

export const dynamic = "force-static";

export default function NotificationPack() {
  if (!pack.decision) {
    return (
      <main>
        <h1>Notification pack</h1>
        <p>No pack has been built for this deployment ({pack.reason || "skipped"}).</p>
      </main>
    );
  }
  const d = pack.decision;
  const f = pack.facts;
  return (
    <main>
      <h1>Notification pack</h1>
      <p className="sub">{pack.policy_name}. Synthetic scenario, not legal advice.</p>
      <div className="card">
        <table><tbody>
          <tr><th>Awareness</th><td>{d.awareness_time} (reading {d.p02})</td></tr>
          <tr><th>Regulator deadline</th><td>{d.deadline}</td></tr>
          <tr><th>Filing slot</th><td>{d.filing_slot}</td></tr>
          <tr><th>Risk score</th><td>{d.score}: individuals {d.individuals_basis}</td></tr>
          <tr><th>Guardian notices</th><td>{d.guardians} (reading {d.p07})</td></tr>
          <tr><th>Direct notices</th><td>{d.direct_notices}</td></tr>
          <tr><th>Requests</th><td>{f.total_requests} total: {f.internal_requests} internal, {f.external_requests} external ({f.external_full_downloads} full, {f.external_partial_responses} partial, {f.external_metadata_only} metadata-only), {f.external_actors} external actors</td></tr>
          <tr><th>Affected subjects</th><td>{f.affected_subjects}</td></tr>
        </tbody></table>
      </div>
      <h2>Regulator notice</h2>
      {Object.keys(pack.notices.regulator).map((k) => (
        <div className="card" key={k}><label>{k}</label><div>{pack.notices.regulator[k]}</div></div>
      ))}
      <h2>Data-subject notice{d.guardians > 0 ? " (guardian version for minors)" : ""}</h2>
      {Object.keys(pack.notices.subject).map((k) => (
        <div className="card" key={k}><label>{k}</label><div>{pack.notices.subject[k]}</div></div>
      ))}
    </main>
  );
}
