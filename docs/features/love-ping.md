# Love Ping

Status: Complete
Last updated: 2026-12-03

## Overview

A few times a day, at unpredictable times, the owner's iPhone gets a Telegram notification suggesting a line to text their partner: a short original line (sweet, appreciative, playful, lightly flirty) or a classic line of poetry or literature. The randomness is the point: it feels spontaneous, not like a scheduled alarm.

## Technical specs

Functional requirements:

- Pings per day: random between `MIN_PINGS` and `MAX_PINGS` (currently 3–5).
- Pings only inside `WINDOW_START`–`WINDOW_END` local time (currently 07:30–23:30, end exclusive), in `TIMEZONE` (currently `Asia/Manila`).
- Consecutive pings are at least `MIN_GAP_MIN` minutes apart (currently 90).
- Each ping carries one line from `src/messages.ts`, never the same line twice in a row.
- Notification format: `💌 Love ping! Text <PARTNER>: "<line>"`.
- Deploying mid-day does not fire a burst of pings for times already past.
- If a ping is late (Telegram outage), the missed pings arrive as **one** catch-up message, not several.
- Fewer than `MIN_PINGS` only happens if the window can't physically fit them at the given gap.

Message pool (`src/messages.ts`), all lines equally likely:

- **Mostly classics**: about 7 in 10 lines are quotes from classic poems, plays, novels, letters and scripture. Image-driven lines (the beloved as sun, star, sea, rose) are preferred.
- **Classic lines must be accurate and public domain.** Use the standard older translation for non-English works. Leave out widely misattributed quotes (e.g. "To love another person is to see the face of God" is from the *Les Mis* musical, not Hugo).
- **Source at the end, in parentheses**: `"<quote> (<Author>, <Work>)"`. Verse line breaks are written as ` / `.
- **Flirty lines stay few and light**: the owner asked for less flirty content. Nothing suggestive among the original lines.

The list has no size limit. A longer list just makes repeats rarer.

Timing is tuned through `[vars]` in `wrangler.toml` plus a redeploy. Lines are changed by editing `src/messages.ts` plus a redeploy.

## Decisions

- **Telegram, not SMS or iOS Shortcuts**: free, reliable push, simple HTTP API.
- **Reminder to the owner, not a message to the partner**: the owner sends the text themselves, so it stays personal.
- **No streaks, stats, or history UI**: out of scope by design.
- **Window widened to 07:30–23:30** (from 09:00–21:30) on 2026-12-02 at the owner's request.
- **Classics over generic lines**: on 2026-12-03 the owner asked for less flirty content and more poetry and literature, then specifically lines that are "actively metaphoring". The list went from 40 to 110 lines.
- **No category weighting**: all lines are equally likely. Weighting by category was not needed once the mix itself was adjusted.
