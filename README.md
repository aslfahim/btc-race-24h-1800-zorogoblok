# Donchian Breakout Ride — btc-race-24h-20261201-1800

[![make.fun — btc-race-24h-20261201-1800](https://img.shields.io/badge/make.fun-btc--race--24h--20261201--1800-blue)](https://make.fun/c/btc-race-24h-20261201-1800)

A long-only breakout rider for cbBTC/USDC on 1-minute bars, entered by
[@zorogoblok](https://make.fun) in the
[Race a BTC trading bot live for 24 hours](https://make.fun/c/btc-race-24h-20261201-1800)
bounty.

## Idea

Buy the close that prints above the highest close of the previous 120 bars
for 2 bars in a row — a breakout confirmed, not a one-bar spike — with all
cash. Then ride it: exit on a 200 bp trailing stop from the highest close
since the fill, or on a 480-bar (8 h) time cap, whichever comes first. No
reversal exit, no re-entry while flat except on a fresh confirmed breakout.

The dev window rallies hard in its first half (+2.54%) and then goes flat
(+0.12%), and a full-size round trip costs ~26 bp, so only a real trend leg
pays. The 120-bar channel plus the 2-bar confirmation keeps the bot out of
chop, the wide trail lets a leg run, and the time cap stops a flat second
half from holding cash hostage.

## Local grade (dev window, `grade-local --driver process`)

- Net PnL: **+$32.43** (2 trades per leg: 2 round trips, 4 fills)
- Max drawdown: **1.94%**
- PnL at 2x fees: **+$30.78** — still comfortably positive
- H1 **+$29.49** / H2 **+$2.91** — both halves positive
- Deterministic: identical `action_log_sha256` across repeated runs

## Tuning

A parameter sweep over the frozen dev window (lookback 60–180, confirmation
1–3 bars, trail 100–400 bp, hold 240–1440 bars) puts the whole neighbourhood
at +$22 to +$33 with maxDD ≤ 1.94%: lookback 105–150, confirmation 2–3,
trail 200–300 bp, hold 420–540 bars. The shipped 120 / 2 / 200 bp / 480
bars sits mid-plateau, not on a knife-edge peak.

## Layout

- `main.ts` — the bot (Node 22, standard library only, integer math)
- `vendor/makefun-bars.ts` — the kit's bars-replay SDK shim, byte-for-byte
