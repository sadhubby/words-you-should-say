# Love Ping

Status: In progress
Last updated: 2026-12-02

## Overview

A few times a day, at unpredictable times, the owner's iPhone gets a Telegram notification suggesting a sweet, flirty, or appreciative line to text their partner. The randomness is the point: it feels spontaneous, not like a scheduled alarm.

## Technical specs

Functional requirements:

- Pings per day: random between `MIN_PINGS` and `MAX_PINGS` (default 3–5).
- Pings only inside `WINDOW_START`–`WINDOW_END` local time (default 09:00–21:30, end exclusive), in `TIMEZONE`.
- Consecutive pings are at least `MIN_GAP_MIN` minutes apart (default 90).
- Each ping carries one line from `src/messages.ts`, never the same line twice in a row.
- Notification format: `💌 Love ping! Text <PARTNER>: "<line>"`.
- Deploying mid-day does not fire a burst of pings for times already past.
- If a ping is late (Telegram outage), the missed pings arrive as **one** catch-up message, not several.
- Fewer than `MIN_PINGS` only happens if the window can't physically fit them at the given gap.

All tuning is done through `[vars]` in `wrangler.toml` plus a redeploy. No code changes needed.

## Decisions

- **Telegram, not SMS or iOS Shortcuts**: free, reliable push, simple HTTP API.
- **Reminder to the owner, not a message to the partner**: the owner sends the text themselves, so it stays personal.
- **No streaks, stats, or history UI**: out of scope by design.
