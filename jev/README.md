# Aomi Second Look (Jev)

A prototype of two places where [Jev](https://docs.typesafe.ai), TypeSafe AI's fast decision model, does work that rules, guards and a slow LLM cannot:

- **Signing gate.** Before an agent wallet signs, Jev compares the user's words with the decoded call, the simulated balance change and facts code computed (amount ratio, price impact, recipient history). It answers `matches_intent` (yes/no probability), `mismatch` (one of eight kinds) and `harm` (0 to 4). The function maps them to sign, ask the owner, or block.
- **Position watch.** For each news, governance, oracle or onchain event, Jev answers `relevant`, `action` (ignore, watch, reduce, exit_now) and `urgency` against the user's open positions. An exit call stages a withdraw commit for the owner to sign.

The questions and thresholds are in [`site/questions.json`](site/questions.json); the decision code is in [`site/functions/api/judge.js`](site/functions/api/judge.js). [`site/scenarios.json`](site/scenarios.json) holds 12 commits and 10 events, each labeled with the outcome a careful human would pick.

## Run

```sh
cd site
npx wrangler pages dev .                       # local; paste a Jev key on the page
npx wrangler pages deploy . --project-name aomi-second-look
npx wrangler pages secret put JEV_API_KEY --project-name aomi-second-look   # optional: judge without a pasted key
```

Deploy from inside `site/`: Pages looks for `functions/` in the working directory.

Jev refuses browser calls from other origins, so the page always calls Jev through `/api/judge`. The function only asks the two fixed question sets, so a configured key cannot be spent on anything else.

## Evaluate

```sh
JEV_API_KEY=... node eval/run.mjs
```

It runs every scenario through the same function and writes `eval/results.json`. Copy that file to `site/results.json` to show the recorded results on the page.

## Where it would live in Aomi

The gate belongs in Commit Service after `PolicySet::evaluate` and `aomi_guards::assess`, reusing the existing owner-approval path for "ask". The watch is a separate worker that asks the Aomi agent to stage the exit.
