import { useCart } from "@/lib/cart";

export const FREE_DELIVERY_THRESHOLD = 100;
export const FREE_GIFT_THRESHOLD = 50;

function Bar({
  label,
  current,
  target,
  gradient,
}: {
  label: React.ReactNode;
  current: number;
  target: number;
  gradient: string;
}) {
  const pct = Math.min(100, (current / target) * 100);
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-pink-900">{label}</span>
        <span className="text-xs text-pink-700 font-semibold">
          ${current.toFixed(2)} / ${target}
        </span>
      </div>
      <div className="h-2 bg-pink-200 rounded-full overflow-hidden mt-1.5">
        <div
          className={`h-full ${gradient} transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function DeliveryProgress({ sticky = false }: { sticky?: boolean }) {
  const { subtotal } = useCart();

  const giftLabel =
    subtotal <= 0 ? (
      "Add products to unlock a 🎁 free gift."
    ) : subtotal < FREE_GIFT_THRESHOLD ? (
      <>
        Add <b>${(FREE_GIFT_THRESHOLD - subtotal).toFixed(2)}</b> more to unlock a{" "}
        <b>🎁 FREE GIFT</b>.
      </>
    ) : (
      <>🎁 Free gift unlocked!</>
    );

  const delivLabel =
    subtotal <= 0 ? (
      "Add products to unlock free delivery."
    ) : subtotal < FREE_DELIVERY_THRESHOLD ? (
      <>
        Add <b>${(FREE_DELIVERY_THRESHOLD - subtotal).toFixed(2)}</b> more for <b>FREE DELIVERY</b>.
      </>
    ) : (
      <>🎉 Free delivery unlocked!</>
    );

  return (
    <div className={`${sticky ? "sticky top-0 z-30" : ""} bg-pink-50 border-b border-pink-200`}>
      <div className="max-w-7xl mx-auto px-4 py-2 space-y-2">
        <Bar
          label={giftLabel}
          current={subtotal}
          target={FREE_GIFT_THRESHOLD}
          gradient="bg-gradient-to-r from-rose-400 to-pink-500"
        />
        <Bar
          label={delivLabel}
          current={subtotal}
          target={FREE_DELIVERY_THRESHOLD}
          gradient="bg-gradient-to-r from-pink-500 to-pink-700"
        />
      </div>
    </div>
  );
}
