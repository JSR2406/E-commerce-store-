const test=require("node:test");
const assert=require("node:assert/strict");
const {buildPreview,PreviewError,priceCents}=require("../services/checkoutPreview");
const fixture={_id:"0123456789abcdef01234567",name:"Synthetic catalog item",price:0.1,stockQuantity:3};

test("integer cents from catalog only and null uncalculated totals",()=>{
  const result=buildPreview([{product:fixture,quantity:3,price:999,user:"ignored"}]);
  assert.equal(result.subtotalCents,30);
  assert.equal(result.totalDueCents,null);
  assert.equal(result.orderCreated,false);
  assert.equal(result.inventoryReserved,false);
  assert.equal(result.paymentStatus,"not_requested");
});
test("malformed, fractional, stale and duplicate cart values fail closed",()=>{
  for(const quantity of [0,-1,1.5,"1",undefined,4]){
    assert.throws(()=>buildPreview([{product:fixture,quantity}]),PreviewError);
  }
  assert.throws(()=>buildPreview([{product:null,quantity:1}]),PreviewError);
  assert.throws(()=>buildPreview([{product:fixture,quantity:1},{product:fixture,quantity:1}]),PreviewError);
  for(const price of [NaN,Infinity,-1,"0.1",0.123,1000001]) assert.throws(()=>priceCents(price),PreviewError);
  assert.equal(priceCents(0),0);
  assert.equal(priceCents(1.23),123);
});

test("corrupt rows and case-variant duplicate catalog IDs fail closed", () => {
  for (const row of [null, undefined, [], 0, "invalid"]) {
    assert.throws(() => buildPreview([row]), err => err instanceof PreviewError && err.status === 409);
  }
  assert.throws(() => buildPreview([
    {product: fixture, quantity: 1},
    {product: {...fixture, _id: fixture._id.toUpperCase()}, quantity: 1}
  ]), err => err instanceof PreviewError && err.status === 409);
  assert.equal(buildPreview([{product: {...fixture, _id: fixture._id.toUpperCase()}, quantity: 1}]).items[0].productId, fixture._id);
});
