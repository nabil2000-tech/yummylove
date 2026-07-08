// Points / cashback system
// 1 point per $1 spent. Redemption: 150 points = $1.00
export const POINTS_PER_DOLLAR = 1;
export const POINTS_PER_DOLLAR_REDEEM = 150; // 150 pts = $1
export const MIN_REDEEM_POINTS = 150;

export function pointsFromSubtotal(subtotal: number): number {
  return Math.floor(Math.max(0, subtotal) * POINTS_PER_DOLLAR);
}

export function pointsToUSD(pts: number): number {
  return Math.max(0, pts) / POINTS_PER_DOLLAR_REDEEM;
}

export function usdToPointsCost(usd: number): number {
  return Math.ceil(Math.max(0, usd) * POINTS_PER_DOLLAR_REDEEM);
}

// Clamp redemption: multiples of MIN_REDEEM_POINTS, cannot exceed order total or balance
export function clampRedeem(requested: number, balance: number, orderTotalUSD: number): number {
  const maxByBalance = Math.floor(balance / MIN_REDEEM_POINTS) * MIN_REDEEM_POINTS;
  const maxByOrder =
    Math.floor((orderTotalUSD * POINTS_PER_DOLLAR_REDEEM) / MIN_REDEEM_POINTS) * MIN_REDEEM_POINTS;
  const cap = Math.min(maxByBalance, maxByOrder);
  const req = Math.floor(Math.max(0, requested) / MIN_REDEEM_POINTS) * MIN_REDEEM_POINTS;
  return Math.min(req, cap);
}
