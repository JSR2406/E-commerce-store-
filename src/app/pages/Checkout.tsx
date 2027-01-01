/** Historical design source, not the active client workspace. No payment collection. */
export function Checkout() {
  return (
    <main className="container mx-auto p-8">
      <h1 className="text-2xl font-bold">Checkout preview only</h1>
      <p>Order placement and payment are disabled. This design route does not collect addresses, card numbers or UPI details.</p>
      <p>Use the supported client cart preview to see server-owned catalog pricing. Shipping, tax and total due are not calculated.</p>
    </main>
  );
}
