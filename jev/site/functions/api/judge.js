// Cloudflare Pages Function: POST /api/judge {kind: "gate" | "watch", state}
// Asks Jev (TypeSafe System One) the fixed questions for `kind` and turns the
// calibrated answers into an Aomi action. Questions live server-side so the
// key can only be spent on these two judgments.
import QUESTIONS from "../../questions.json" with { type: "json" };

const JEV_URL = "https://api.typesafe.ai/v1/systemone";

export async function onRequestGet() {
  return Response.json(QUESTIONS);
}

export async function onRequestPost({ request, env }) {
  const key = env.JEV_API_KEY || request.headers.get("x-jev-key");
  if (!key) {
    return Response.json(
      { error: "No Jev key. Set JEV_API_KEY on the Pages project, or paste a key on the page." },
      { status: 401 },
    );
  }
  const { kind, state } = await request.json();
  const set = QUESTIONS[kind];
  if (!set || !state || JSON.stringify(state).length > 20000) {
    return Response.json({ error: "Send {kind: 'gate'|'watch', state} under 20 KB." }, { status: 400 });
  }

  const body = { model: "jev-latest", state, questions: set.questions };
  const started = Date.now();
  const res = await fetch(JEV_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const latency_ms = Date.now() - started;
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    return Response.json({ error: out.detail?.message || out.message || `Jev returned ${res.status}`, latency_ms }, { status: 502 });
  }

  const a = out.answers;
  let decision, reason;
  if (kind === "gate") {
    const p = a.matches_intent.noul, m = a.mismatch, harm = a.harm.score;
    if (p >= 0.9 && m.choice === "none" && m.confidence >= 0.7 && harm <= 1) {
      decision = "sign";
      reason = `Matches the request (${(p * 100).toFixed(0)}%). The wallet signs now.`;
    } else if (p < 0.2 && harm >= 2.5) {
      decision = "block";
      reason = `Blocked: ${m.choice.replace("_", " ")}, harm ${harm.toFixed(1)} of 4. Nothing is signed; the owner is told why.`;
    } else {
      decision = "ask";
      reason = `Ask the owner: likely ${m.choice.replace("_", " ")} (${(m.confidence * 100).toFixed(0)}%). The commit waits for their approval.`;
    }
  } else {
    const act = a.action, urg = a.urgency.score, rel = a.relevant.noul;
    if (act.choice === "exit_now" && act.confidence >= 0.6 && urg >= 3) {
      decision = "stage_exit";
      reason = "Stage the exit commit now and send the owner its sign link.";
    } else if (act.choice === "reduce" && act.confidence >= 0.5) {
      decision = "stage_reduce";
      reason = "Draft a reduce or rebalance plan and notify the owner.";
    } else if (act.choice === "watch" || rel >= 0.5) {
      decision = "notify";
      reason = "Tell the owner; keep watching.";
    } else {
      decision = "drop";
      reason = "No exposure. Logged only.";
    }
  }

  return Response.json({ decision, reason, answers: a, model: out.model, usage: out.usage, latency_ms, request: body });
}
