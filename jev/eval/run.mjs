// Runs every scenario through the same Pages Function the site uses and
// prints agreement with the expected outcome. Usage: JEV_API_KEY=... node eval/run.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { onRequestPost } from "../site/functions/api/judge.js";

const S = JSON.parse(readFileSync(new URL("../site/scenarios.json", import.meta.url)));
const env = { JEV_API_KEY: process.env.JEV_API_KEY };
const call = async (kind, state) => {
  const req = new Request("http://local/api/judge", { method: "POST", body: JSON.stringify({ kind, state }) });
  return (await onRequestPost({ request: req, env })).json();
};

const rows = [];
for (const s of S.gate) {
  const r = await call("gate", s.state);
  if (r.error) throw new Error(`${s.id}: ${r.error}`);
  rows.push({ kind: "gate", id: s.id, expect: s.expect.decision, got: r.decision, decision: r.decision, reason: r.reason, model: r.model, expect_label: s.expect.mismatch, label: r.answers.mismatch.choice,
    p_match: +r.answers.matches_intent.noul.toFixed(3), harm: +r.answers.harm.score.toFixed(2), ms: r.latency_ms, tokens: r.usage?.input_tokens, answers: r.answers });
}
for (const e of S.watch.events) {
  const r = await call("watch", { positions: S.watch.positions, event: e.event });
  if (r.error) throw new Error(`${e.id}: ${r.error}`);
  rows.push({ kind: "watch", id: e.id, expect: e.expect.action, got: r.answers.action.choice, decision: r.decision, reason: r.reason, model: r.model,
    conf: +r.answers.action.confidence.toFixed(3), urgency: +r.answers.urgency.score.toFixed(2), relevant: +r.answers.relevant.noul.toFixed(3), ms: r.latency_ms, tokens: r.usage?.input_tokens, answers: r.answers });
}
for (const r of rows) console.log(r.expect === r.got ? "ok  " : "MISS", r.kind, r.id.padEnd(16), "expect", r.expect.padEnd(9), "got", String(r.got).padEnd(9), r.label ?? "", r.p_match ?? r.conf, `${r.ms}ms`);
const ok = (k) => rows.filter((r) => r.kind === k && r.expect === r.got).length + "/" + rows.filter((r) => r.kind === k).length;
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
console.log(`gate ${ok("gate")}  watch ${ok("watch")}  median ${ms[ms.length >> 1]}ms  max ${ms.at(-1)}ms`);
writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify({ ran_at: new Date().toISOString(), rows }, null, 1));
