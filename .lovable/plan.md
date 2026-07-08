## Goal

Make every admin page fully mobile-friendly (no horizontal scroll), harden checkout math/points, prefill user info, and make the storefront resilient under heavy load / provider hiccups.

## 1. Admin mobile responsiveness (no horizontal scroll)

For each admin page — `AdminProducts`, `AdminOrders`, `AdminCategories`, `AdminBanners`, `AdminReviews`, `AdminPromos`, `AdminCustomers`, `AdminSettings`, `Admin` shell:

- Wrap every `<table>` in a container that switches to a stacked card list under `sm:` (`hidden sm:table` + `sm:hidden` card list) so no page ever needs horizontal scroll on mobile.
- Convert action button rows to `flex-wrap gap-2`, full-width primary buttons on mobile (`w-full sm:w-auto`).
- Filters/toolbars → `grid grid-cols-1 sm:grid-cols-N gap-2`.
- Dialog/Sheet contents → `max-h-[90vh] overflow-y-auto px-4`, form fields stack.
- Apply the `grid-cols-[minmax(0,1fr)_auto] + min-w-0 + shrink-0 + truncate` header pattern to every card header.
- Admin sidebar/nav on mobile → collapsible drawer, tap targets ≥44px.

## 2. Checkout hardening

- **Prefill**: on Checkout mount, pull `auth.user` + `profiles` row → prefill `name`, `email`, `phone` (read-only email if signed in).
- **Qty guard**: cart `update()` rejects `NaN`/empty/`<1`; input uses `type="number" min={1}` with `onBlur` clamp so the field cannot be left empty. Same guard in ProductPage add-to-cart.
- **Idempotent order submit**: generate a client `idempotency_key` (uuid) per checkout attempt stored in state; server insert uses it as unique key to prevent duplicates on double-click / retry. Submit button disabled while `pending`.
- **Real math**: recompute subtotal from line items at submit time (already done — verify), server-side recompute in an RPC or before insert, reject if client total mismatches by >$0.01.
- **Points**:
  - Re-fetch balance immediately before submit.
  - `clampRedeem` against fresh balance + order floor.
  - Atomic RPC `redeem_and_place_order(order_payload, redeem_pts)` that debits `profiles.points`, inserts `points_ledger` row (negative), inserts order — all in one transaction. On failure, nothing debited.
  - On order cancel/delete by admin: RPC `refund_order_points(order_id)` returns redeemed pts, removes earned pts if not delivered. Wire into AdminOrders status change.
  - Fire `notifyPointsChange()` after any change so `usePoints` refreshes live.

## 3. Auth-driven prefill

- Extend `profiles` row select in Checkout to `full_name, email, phone`.
- Save last-used shipping fields back to `profiles` on successful order so next checkout is one tap.

## 4. Performance & resilience (10k+ spike safe)

- **Query defaults**: raise `staleTime` on product/category/banner queries to 5 min; `gcTime` 30 min; `refetchOnWindowFocus: false`. Already partly set — audit and unify.
- **Image resilience**: `/api/public/img/$` — add `stale-while-revalidate=86400` + `s-maxage=31536000` so CDN keeps serving during backend hiccups; add `onError` fallback in `ProductCard` / `ProductGallery` to a local placeholder so a dead image never blocks layout.
- **Realtime**: throttle invalidations (debounce 300ms per table) to avoid refetch storms when admin bulk-edits.
- **No forced reloads**: audit for `window.location.reload()` calls in admin — replace with `queryClient.invalidateQueries`.
- **Pagination**: AdminProducts / AdminOrders / AdminCustomers use range-based pagination (50/page) instead of full-table selects to keep egress flat at scale.

## 5. Verification

- `bun run build` clean.
- Playwright: load `/admin/orders`, `/admin/products`, `/admin/customers` at 375px viewport, assert `document.documentElement.scrollWidth <= innerWidth`, screenshot each.
- Playwright: signed-in checkout — name/email prefilled, qty input can't go empty, double-click submit yields one order, points debited exactly once.

## Technical notes

- New migration: unique index on `orders(idempotency_key)` (nullable), RPCs `place_order_atomic` and `refund_order_points`.
- New helpers: `src/lib/order.ts` (idempotency key + submit wrapper), extend `src/lib/cart.ts` qty guard.
- No new deps.
