# AGENTS.md

Love Ping: a Cloudflare Worker that sends random "text your partner" reminders to an iPhone via Telegram.
Design: `docs/architecture/love-ping.md` · Requirements: `docs/features/love-ping.md` · Setup: `docs/guides/setup-and-deploy.md`

## Constraints

- **Zero cost**: everything must run on free tiers with no payment method on file (Workers Free, KV, cron, `*.workers.dev`). Never add Workers Paid, R2, or other paid add-ons.
- **Scope**: just the randomizer. No streaks, stats, dashboards, or extras unless the user asks.

## Code

- **No runtime dependencies**: the Worker uses only platform APIs (`fetch`, `Intl`, KV). Dev dependencies are fine.
- **Injectable for tests**: keep `now` and `rng` as parameters on `tick` and `generateDailyTimes` so tests stay deterministic.
- **Env type**: `src/env.ts` is hand-written. When you add a var or secret, update it together with `wrangler.toml`.

## Messages

- **Classic lines**: only accurate, public-domain quotes, ending with `(Author, Work)`. Never add misattributed quotes. Full rules are in `docs/features/love-ping.md`.
- **Tone**: keep flirty lines few and light. Prefer poetic, metaphor-rich classics.

## Workflow

- **Verify before done**: `npm test`, `npm run typecheck`, and `npx wrangler deploy --dry-run` must all pass.
- **Secrets**: `BOT_TOKEN` and `CHAT_ID` live in `wrangler secret` (prod) and `.dev.vars` (local, gitignored). Never commit them.
- **Docs**: use the `serialize-context` skill to record settled decisions in `docs/`.
- **Commits**: use Conventional Commits (`feat`, `fix`, `docs`, `chore`, `test`, `build`, with an optional scope). The owner merges and pushes to `main`. Commit or push only when asked.
- **Deploy after changes**: run `npx wrangler deploy` after changing `src/` or `wrangler.toml`, once checks pass. That is what makes a change live.
