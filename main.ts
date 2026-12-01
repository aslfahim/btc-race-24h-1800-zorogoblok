// Donchian Breakout Ride — btc-race-24h-20261201-1800 (@zorogoblok)
//
// A long-only breakout rider for cbBTC/USDC on 1-minute bars.
//
// Entry: the close prints above the highest close of the previous 120 bars
// for 2 bars in a row (a breakout confirmed, not a one-bar spike), then the
// bot buys with all of its cash at the next bar's open.
//
// Exit: whichever comes first —
//   * a 200 bp trailing stop measured from the highest close seen since the
//     fill (a wide trail, so a normal pullback does not shake the ride out), or
//   * a 480-bar time cap (8 hours) on the position.
// There is no reversal exit and no re-entry signal while flat: after a sale
// the bot waits for a fresh 2-bar confirmed breakout.
//
// Why this shape: the dev window rallies hard in its first half (+2.54%)
// and then goes flat (+0.12%). A round trip costs ~26 bp (4 bp fee, 2 bp
// modelled slippage, ~7 bp of price impact each way at full size), so only
// a real trend leg pays. The 120-bar channel plus the 2-bar confirmation
// keeps the bot out of chop, the wide trail lets a leg run, and the time cap
// stops a flat second half from holding cash hostage.
//
// All money math is integer (bigint, micro-USDC and raw price units). No
// wall clock, no network, no files, no randomness: two runs on the same
// bars produce the same orders.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';

// Tuned on the frozen dev window by a parameter sweep (see README):
// lookback 105-150, confirmation 2-3, trail 200-300 bp and hold 420-540
// bars all grade +$22 to +$33 with maxDD <= 1.94%; 120 / 2 / 200 / 480
// sits mid-plateau, not on a knife edge.
const LOOKBACK_BARS = 120;
const CONFIRM_BARS = 2;
const TRAIL_BPS = 200n;
const MAX_HOLD_BARS = 480;
// Slippage allowance for one order, measured from the latest close:
// the modelled 2 bp slippage plus impact on a ~$700k-deep pool is far
// below this; 500 bp only guards against a violent one-minute gap.
const MAX_SLIPPAGE_BPS = 500;

const BPS_DENOM = 10_000n;

// Closes seen so far, oldest first, as raw price integers (price_scale 5).
const closes: bigint[] = [];
// Consecutive closes above their own 120-bar channel high, ending now.
let confirmStreak = 0;
// Position bookkeeping, set when a fill first shows up in the account.
let entrySeq = -1;
let peakClose = 0n;

function channelHigh(): bigint | null {
  // Highest close of the LOOKBACK_BARS bars before the latest one.
  if (closes.length <= LOOKBACK_BARS) return null;
  let high = closes[closes.length - 1 - LOOKBACK_BARS];
  for (let i = closes.length - LOOKBACK_BARS; i < closes.length - 1; i++) {
    if (closes[i] > high) high = closes[i];
  }
  return high;
}

function onBatch(state: BarsState, _batch: Batch): OrderInput[] {
  if (state.warmingUp) return [];
  const close = state.close(SYMBOL);
  if (close === null) return [];
  closes.push(close);

  const held = state.positions.get(SYMBOL);
  const qty = held === undefined ? 0n : held.qty;

  // --- flat: look for a confirmed breakout -------------------------------
  if (qty === 0n) {
    // A sale has landed (or the window just started): clear the ride's
    // bookkeeping. This is deliberately done here, not when the sell is
    // decided — if a sell were ever rejected, the trail and the hold clock
    // must survive so the next batch can try again from the true peak.
    entrySeq = -1;
    peakClose = 0n;
    const high = channelHigh();
    if (high === null) return [];
    if (close > high) {
      confirmStreak += 1;
    } else {
      confirmStreak = 0;
    }
    if (confirmStreak >= CONFIRM_BARS && state.cash > 0n) {
      confirmStreak = 0;
      // All cash in. The notional is the spend; the 4 bp fee and the
      // modelled slippage/impact are taken from it by the replay.
      return [{
        side: 'buy',
        symbol: SYMBOL,
        notional_quote_units: state.cash,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      }];
    }
    return [];
  }

  // --- long: ride the trail, honour the time cap -------------------------
  if (entrySeq < 0) {
    // First batch where the fill is visible: anchor the ride here.
    entrySeq = state.seq;
    peakClose = close;
  }
  if (close > peakClose) peakClose = close;
  const heldBars = state.seq - entrySeq;
  const belowTrail = close * BPS_DENOM < peakClose * (BPS_DENOM - TRAIL_BPS);
  if (belowTrail || heldBars >= MAX_HOLD_BARS) {
    return [{
      side: 'sell',
      symbol: SYMBOL,
      qty,
      max_slippage_bps: MAX_SLIPPAGE_BPS,
    }];
  }
  return [];
}

await runBars({ onBatch });
