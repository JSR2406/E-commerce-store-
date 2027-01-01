import { useDispatch, useSelector } from "react-redux";
import { clearCart, removeCartItem, updateCartItem } from "../store/cartSlice";
import QuantityStepper from "../components/QuantityStepper";
import SectionHeading from "../components/SectionHeading";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import http from "../api/http";

const formatMoney = (value) => `$${Number(value || 0).toFixed(2)}`;

export default function CartPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const items = useSelector((state) => state.cart.items);
  const [preview, setPreview] = useState(null);
  const [pending, setPending] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const cartSignature = items.map(item => `${item._id}:${item.quantity}`).sort().join("|");
  useEffect(() => { setPreview(null); }, [cartSignature]);

  const subtotal = items.reduce((sum, item) => {
    const price = item.product?.price ?? item.price ?? 0;
    return sum + price * item.quantity;
  }, 0);

  const checkout = async (event) => {
    event.preventDefault();
    if (!user) {
      navigate("/login");
      return;
    }

    setPending(true);
    setPreviewError("");
    setPreview(null);
    try {
      const { data } = await http.post("/orders/preview", {});
      if (data.status !== "preview_only" || data.orderCreated !== false) throw new Error("Unexpected preview response");
      setPreview({ ...data, cartSignature });
    } catch (err) {
      setPreviewError(err.response?.data?.message || "Preview unavailable. Review cart availability and try again.");
    } finally { setPending(false); }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Cart"
        title="Review your basket."
        description="Adjust quantities and preview server-owned catalog pricing. No order or payment is created."
      />

      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-4">
          {items.length === 0 ? (
            <div className="soft-panel rounded-[2rem] p-8">
              <p className="text-sand-300/70">Your cart is empty.</p>
              <Link to="/catalog" className="mt-4 inline-block rounded-full bg-sand-50 px-5 py-3 text-sm font-semibold text-ink-950">
                Start browsing
              </Link>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item._id}
                className="soft-panel flex flex-col gap-4 rounded-[2rem] p-4 sm:flex-row sm:items-center"
              >
                <img
                  src={item.product?.imageUrl || item.image}
                  alt={item.product?.name || item.name}
                  className="h-28 w-full rounded-[1.25rem] object-cover sm:w-28"
                />
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-sand-50">{item.product?.name || item.name}</h3>
                  <p className="mt-1 text-sm text-sand-300/70">{item.product?.category || "Guest item"}</p>
                  <p className="mt-2 text-sm text-sand-200/80">
                    {formatMoney(item.product?.price ?? item.price)} each
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <QuantityStepper
                    value={item.quantity}
                    onChange={(nextQuantity) =>
                      dispatch(updateCartItem({ itemId: item._id, quantity: nextQuantity }))
                    }
                  />
                  <button
                    onClick={() => dispatch(removeCartItem({ itemId: item._id }))}
                    className="rounded-full border border-white/10 px-4 py-2 text-sm text-sand-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <aside className="soft-panel rounded-[2rem] p-6">
          <h3 className="text-xl font-semibold text-sand-50">Summary</h3>
          <div className="mt-4 space-y-3 text-sm text-sand-200/80">
            <div className="flex items-center justify-between">
              <span>Indicative cart subtotal</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Shipping</span>
              <span>Not calculated in preview</span>
            </div>
          </div>

          <form onSubmit={checkout} className="mt-6 space-y-3">
            <p className="text-sm text-sand-200/80">Review-only estimate. No payment details or address are required.</p>
            <button disabled={pending || items.length === 0} className="w-full rounded-full bg-ember-500 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {pending ? "Checking catalog..." : "Preview checkout"}
            </button>
          </form>
          {previewError && <p role="alert" className="mt-3 text-sm text-red-300">{previewError}</p>}
          {preview && preview.cartSignature === cartSignature && (
            <section aria-live="polite" className="mt-4 space-y-2 rounded-xl border border-white/10 p-3 text-sm">
              <h4 className="font-semibold">Server-priced preview</h4>
              {preview.items.map((line) => (
                <p key={line.productId}>{line.name} × {line.quantity}: {formatMoney(line.lineTotalCents / 100)}</p>
              ))}
              <p>Catalog subtotal: {formatMoney(preview.subtotalCents / 100)} {preview.currency}</p>
              <p>Shipping and tax: not calculated. Total due: unavailable.</p>
              <p>No order placed, stock reserved or payment requested.</p>
            </section>
          )}

          <button
            onClick={() => dispatch(clearCart())}
            className="mt-3 w-full rounded-full border border-white/10 px-5 py-3 text-sm font-semibold text-sand-50"
          >
            Clear cart
          </button>
        </aside>
      </div>
    </div>
  );
}

