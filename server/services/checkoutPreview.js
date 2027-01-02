const MAX_LINES = 50;
const MAX_QUANTITY = 20;
const MAX_PRICE_CENTS = 100000000;

class PreviewError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

function quantityValid(quantity) {
  return Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY;
}

function objectIdValid(id) {
  return typeof id === "string" && /^[a-fA-F0-9]{24}$/.test(id);
}

function onlyFields(body, allowed) {
  return body && typeof body === "object" && !Array.isArray(body) &&
    Object.keys(body).every((key) => allowed.includes(key));
}

function priceCents(price) {
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    throw new PreviewError("Catalog price unavailable", 409);
  }
  const scaled = price * 100;
  const cents = Math.round(scaled);
  if (!Number.isSafeInteger(cents) || cents > MAX_PRICE_CENTS ||
      Math.abs(scaled - cents) > 0.000001) {
    throw new PreviewError("Catalog price unavailable", 409);
  }
  return cents;
}

function available(quantity, stockQuantity) {
  return quantityValid(quantity) && Number.isSafeInteger(stockQuantity) &&
    stockQuantity >= 0 && quantity <= stockQuantity;
}

function buildPreview(cartItems) {
  if (!Array.isArray(cartItems) || cartItems.length < 1)
    throw new PreviewError("Cart is empty");
  if (cartItems.length > MAX_LINES)
    throw new PreviewError("Cart exceeds preview limit", 409);
  const seen = new Set();
  const items = [];
  let subtotalCents = 0;
  for (const line of cartItems) {
    if (!line || typeof line !== "object" || Array.isArray(line))
      throw new PreviewError("Cart has an unavailable or duplicate product", 409);
    const product = line.product;
    const rawId = product && String(product._id);
    const id = typeof rawId === "string" ? rawId.toLowerCase() : rawId;
    if (!product || !objectIdValid(id) || seen.has(id) || typeof product.name !== "string")
      throw new PreviewError("Cart has an unavailable or duplicate product", 409);
    seen.add(id);
    if (!available(line.quantity, product.stockQuantity))
      throw new PreviewError("Cart quantity exceeds current availability", 409);
    const unitPriceCents = priceCents(product.price);
    const lineTotalCents = unitPriceCents * line.quantity;
    subtotalCents += lineTotalCents;
    items.push({ productId:id, name:product.name, quantity:line.quantity, unitPriceCents, lineTotalCents });
  }
  return {
    status:"preview_only", orderCreated:false, paymentStatus:"not_requested",
    currency:"USD", items, subtotalCents, shippingCents:null, taxCents:null,
    totalDueCents:null, inventoryReserved:false,
    notice:"Catalog estimate only. No order placed, stock reserved, payment collected or shipping/tax calculated.",
  };
}

module.exports = { MAX_LINES, MAX_QUANTITY, PreviewError, quantityValid, objectIdValid, onlyFields, priceCents, available, buildPreview };
