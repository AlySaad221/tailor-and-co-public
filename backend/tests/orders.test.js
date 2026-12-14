// Orders: prices from the database, stock reservation, cancellation, status workflow, notifications.
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const Product = require("../models/product.model");
const Notification = require("../models/notification.model");
const Job = require("../models/job.model");
const queue = require("../jobs/queue");
const { startTestServer, loginAs, makeCategories } = require("./helpers");

let ctx, admin, staff, alice, bob, shirt, jeans;
const address = { shippingAddress: "12 Nile St, Cairo", phone: "+201001234567" };
const stockOf = async (p) => (await Product.findById(p._id)).stock;

before(async () => {
  ctx = await startTestServer("orders");
  admin = await loginAs(ctx.api, "admin");
  staff = await loginAs(ctx.api, "staff");
  alice = await loginAs(ctx.api, "customer", "alice@test.com");
  bob = await loginAs(ctx.api, "customer", "bob@test.com");
  const cats = await makeCategories();
  shirt = await Product.create({ name: "Test Shirt", price: 20, category: cats.men._id, sizes: ["M", "L"], stock: 8 });
  jeans = await Product.create({ name: "Test Jeans", price: 50, category: cats.women._id, stock: 2 });
});
after(() => ctx.stop());

describe("placing orders", () => {
  test("requires login and validates input", async () => {
    assert.equal((await ctx.api("POST", "/orders", { body: {} })).status, 401);
    const t = alice.token;
    assert.equal((await ctx.api("POST", "/orders", { token: t, body: { ...address, items: [] } })).status, 400);
    assert.equal((await ctx.api("POST", "/orders", { token: t, body: { items: [{ productId: shirt.id, size: "M", quantity: 1 }] } })).status, 400);
    assert.equal((await ctx.api("POST", "/orders", { token: t, body: { ...address, items: [{ productId: shirt.id, size: "XL", quantity: 1 }] } })).status, 400);
    assert.equal((await ctx.api("POST", "/orders", { token: t, body: { ...address, items: [{ productId: shirt.id, size: "M", quantity: 0 }] } })).status, 400);
  });

  test("total uses database prices (client price ignored), stock goes down, staff is notified", async () => {
    const res = await ctx.api("POST", "/orders", {
      token: alice.token,
      body: { ...address, items: [{ productId: shirt.id, size: "M", quantity: 2, price: 0.01 }, { productId: shirt.id, size: "L", quantity: 1 }] },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.total, 60);
    assert.equal(await stockOf(shirt), 5);

    await new Promise((r) => setTimeout(r, 100)); // notifications are sent after the response
    assert.equal(await Notification.countDocuments({ type: "order_placed" }), 2); // admin + staff
  });

  test("an order that drops stock to the threshold queues a low-stock job", async () => {
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(await Job.exists({ name: "low-stock-alert" }));
    await queue.drain();
    const alert = await Notification.findOne({ type: "low_stock" });
    assert.match(alert.message, /Test Shirt/);
  });

  test("not enough stock returns 409 and leaves stock untouched", async () => {
    const res = await ctx.api("POST", "/orders", {
      token: alice.token,
      body: { ...address, items: [{ productId: jeans.id, size: "M", quantity: 1 }, { productId: shirt.id, size: "M", quantity: 30 }] },
    });
    assert.equal(res.status, 409);
    assert.equal(await stockOf(jeans), 2);
    assert.equal(await stockOf(shirt), 5);
  });
});

describe("managing orders", () => {
  test("customers see only their own orders; staff see all with filters and pagination", async () => {
    await ctx.api("POST", "/orders", { token: bob.token, body: { ...address, items: [{ productId: jeans.id, size: "S", quantity: 1 }] } });
    assert.equal((await ctx.api("GET", "/orders/mine", { token: alice.token })).body.total, 1);
    assert.equal((await ctx.api("GET", "/orders", { token: alice.token })).status, 403);

    const all = await ctx.api("GET", "/orders?limit=1", { token: staff.token });
    assert.equal(all.body.total, 2);
    assert.equal(all.body.data.length, 1);
    assert.ok(all.body.data[0].user.email);
    assert.equal((await ctx.api("GET", "/orders?search=bob", { token: staff.token })).body.total, 1);
    assert.equal((await ctx.api("GET", "/orders?status=shipped", { token: staff.token })).body.total, 0);
  });

  test("customer can cancel a pending order (stock restored) but not someone else's", async () => {
    const mine = (await ctx.api("GET", "/orders/mine", { token: alice.token })).body.data[0];
    assert.equal((await ctx.api("PATCH", `/orders/${mine._id}/cancel`, { token: bob.token })).status, 404);
    const res = await ctx.api("PATCH", `/orders/${mine._id}/cancel`, { token: alice.token });
    assert.equal(res.body.status, "cancelled");
    assert.equal(await stockOf(shirt), 8);
    assert.equal((await ctx.api("PATCH", `/orders/${mine._id}/cancel`, { token: alice.token })).status, 400);
  });

  test("staff change status, the customer is notified; cancelled orders cannot be reopened", async () => {
    const bobOrder = (await ctx.api("GET", "/orders/mine", { token: bob.token })).body.data[0];
    assert.equal((await ctx.api("PATCH", `/orders/${bobOrder._id}/status`, { token: bob.token, body: { status: "shipped" } })).status, 403);
    assert.equal((await ctx.api("PATCH", `/orders/${bobOrder._id}/status`, { token: staff.token, body: { status: "bogus" } })).status, 400);
    assert.equal((await ctx.api("PATCH", `/orders/${bobOrder._id}/status`, { token: staff.token, body: { status: "shipped" } })).body.status, "shipped");
    assert.equal((await ctx.api("PATCH", `/orders/${bobOrder._id}/cancel`, { token: bob.token })).status, 400);

    await new Promise((r) => setTimeout(r, 100));
    const inbox = await ctx.api("GET", "/notifications", { token: bob.token });
    assert.equal(inbox.body.unread, 1);
    assert.match(inbox.body.data[0].message, /shipped/);
    assert.equal((await ctx.api("PATCH", "/notifications/read-all", { token: bob.token })).body.updated, 1);

    const aliceOrder = (await ctx.api("GET", "/orders/mine", { token: alice.token })).body.data[0];
    assert.equal((await ctx.api("PATCH", `/orders/${aliceOrder._id}/status`, { token: admin.token, body: { status: "pending" } })).status, 400);
  });
});
