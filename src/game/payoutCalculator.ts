import { GAME_CONFIG } from './gameConfig';
import { displayMultiplier } from './multiplierCalculator';

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Bet × the shown multiplier, rounded down to the cent and capped at the max win. */
export function payoutFor(bet: number, multiplier: number, maxWin: number = GAME_CONFIG.maxWin): number {
  return Math.min(Math.floor(bet * displayMultiplier(multiplier) * 100 + 1e-6) / 100, maxWin);
}

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(amount: number, currency: string = GAME_CONFIG.currency): string {
  let formatter = formatters.get(currency);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
    } catch {
      formatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    formatters.set(currency, formatter);
  }
  // "R 1,234.50": a thin space between the rand sign and the number reads better.
  return formatter.format(amount).replace(/^(-?)R/, '$1R ');
}
