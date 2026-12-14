// Integration tests for the recommendation system endpoints.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Product = require("../models/product.model");
const { startTestServer, loginAs, makeCategories } = require("./helpers");

let ctx, user, tee1, tee2;
before(async () => {
  ctx = await startTestServer("recs");
  user = await loginAs(ctx.api, "customer");
  const { men, women } = await makeCategories();
  tee1 = await Product.create({ name: "White Tee", description: "cotton t-shirt", price: 20, category: men._id, sizes: ["M"], stock: 9 });
  tee2 = await Product.create({ name: "Black Graphic Tee", description: "graphic t-shirt", price: 25, category: men._id, sizes: ["M"], stock: 9 });
  await Product.create({ name: "Wide Pants", description: "relaxed pants", price: 40, category: women._id, stock: 9 });
});
after(() => ctx.stop());

test("similar products come back with reasons; bad id 400, unknown id 404", async () => {
  const res = await ctx.api("GET", `/products/${tee1.id}/similar?limit=2`);
  assert.equal(res.status, 200);
  assert.equal(res.body[0].product._id, tee2.id);
  assert.ok(res.body[0].matchedTerms.length > 0);
  assert.equal((await ctx.api("GET", "/products/abc/similar")).status, 400);
  assert.equal((await ctx.api("GET", `/products/${new mongoose.Types.ObjectId()}/similar`)).status, 404);
});

test("guests (and invalid tokens) get popular products", async () => {
  assert.equal((await ctx.api("GET", "/recommendations")).body.strategy, "popular");
  assert.equal((await ctx.api("GET", "/recommendations", { token: "garbage" })).body.strategy, "popular");
});

test("after an order the user gets personalised picks without what they bought; cancelling resets it", async () => {
  const order = await ctx.api("POST", "/orders", {
    token: user.token,
    body: { shippingAddress: "1 Test St", phone: "+201001234567", items: [{ productId: tee1.id, size: "M", quantity: 1 }] },
  });
  assert.equal(order.status, 201);
  const res = await ctx.api("GET", "/recommendations?limit=2", { token: user.token });
  assert.equal(res.body.strategy, "personalized");
  assert.ok(!res.body.items.some((i) => i.product._id === tee1.id));
  assert.equal(res.body.items[0].product._id, tee2.id);

  await ctx.api("PATCH", `/orders/${order.body._id}/cancel`, { token: user.token });
  assert.equal((await ctx.api("GET", "/recommendations", { token: user.token })).body.strategy, "popular");
});

test("model info describes the model", async () => {
  const info = (await ctx.api("GET", "/recommendations/info")).body;
  assert.equal(info.products, 3);
  assert.ok(info.vocabulary > 0);
});
