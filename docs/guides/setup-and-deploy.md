# Setup and deploy

Status: Complete
Last updated: 2026-12-03

## Overview

How to go from a fresh clone to a live Worker, and how to test it. Background and rationale are in `PLAN.md` and `docs/architecture/love-ping.md`.

## Technical specs

### One-time setup

1. Telegram: create a bot with `@BotFather` (`/newbot`). Message the bot once, then read `message.chat.id` from `https://api.telegram.org/bot<TOKEN>/getUpdates`.
2. `npm install`
   - npm 11 blocks install scripts for `esbuild` and `workerd`. Tests and `deploy --dry-run` work without them. If `npm run dev` fails, run `npm approve-scripts esbuild workerd`.
3. `npx wrangler login` (opens the browser; free Cloudflare account, no card).
4. `npx wrangler kv namespace create PINGS`, then paste the id over the `REPLACE_WITH_ID...` placeholder in `wrangler.toml`.
5. Set `TIMEZONE` (and optionally `PARTNER`) in `wrangler.toml`.
6. Secrets: `npx wrangler secret put BOT_TOKEN` and `npx wrangler secret put CHAT_ID`.
7. Local secrets: `cp .dev.vars.example .dev.vars` and fill it in (gitignored).
8. iPhone: allow Telegram notifications, and allow Telegram in Settings → Focus.

### Verify

```bash
npm test                         # scheduler + tick unit tests
npm run typecheck
npx wrangler deploy --dry-run    # bundles without uploading
npm run dev                      # then, in another shell:
curl "http://localhost:8787/__scheduled?cron=*/5+*+*+*+*"
```

For a local test that actually sends, temporarily widen `WINDOW_START`/`WINDOW_END` to cover the current time and delete the day's `plan:` key from local KV (`.wrangler/`), or wait for the next day.

### Deploy and watch

```bash
npm run deploy
npx wrangler tail     # live logs
```

If deploy uploads the code but fails on triggers with `You need a workers.dev subdomain ... [code: 10063]`, the account has no `workers.dev` subdomain yet. Cloudflare requires one before it will save cron triggers, even with `workers_dev = false`. Open **Workers & Pages** in the dashboard once (that creates it, or set one under Account details → Subdomain), then deploy again.

The first time you run `wrangler secret put` before any deploy, it asks to create the Worker. Answer yes.

### Tuning

Edit `[vars]` in `wrangler.toml` and redeploy. A change to the window or ping counts takes effect from the **next** day's plan, because today's plan is already in KV.

Edit `src/messages.ts` and redeploy to change the lines. This takes effect on the very next ping. For new classic lines, follow the rules in `docs/features/love-ping.md` (accurate, public domain, source in parentheses).

Changing a secret (`wrangler secret put`) applies immediately. No redeploy needed.

### Troubleshooting

- **Telegram `404 Not Found`** on `sendMessage`: the bot token in the URL is wrong. Common causes: `<>` brackets left in, the `bot` prefix missing, or a partial token. A wrong chat id gives `chat not found` instead. Once a test curl returns `"ok":true`, set the secret again with the same token.
- **The KV namespace id in `wrangler.toml` is not a credential** and is not the bot token.
- **Nothing arriving**: run `npx wrangler tail`. Check the bot chat isn't muted and that Telegram is allowed in iPhone Focus modes.
