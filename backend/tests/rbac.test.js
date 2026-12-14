// Role-based access control is enforced by backend middleware for all three roles.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer, loginAs, makeCategories } = require("./helpers");

let ctx, admin, staff, customer, cats;
before(async () => {
  ctx = await startTestServer("rbac");
  admin = await loginAs(ctx.api, "admin");
  staff = await loginAs(ctx.api, "staff");
  customer = await loginAs(ctx.api, "customer");
  cats = await makeCategories();
});
after(() => ctx.stop());

test("customers cannot manage products; staff can create and edit but not delete; admin can delete", async () => {
  const payload = { name: "Hoodie", price: 40, category: cats.men.id };
  assert.equal((await ctx.api("POST", "/products", { body: payload })).status, 401);
  assert.equal((await ctx.api("POST", "/products", { body: payload, token: customer.token })).status, 403);

  const created = await ctx.api("POST", "/products", { body: payload, token: staff.token });
  assert.equal(created.status, 201);
  assert.equal(created.body.category.name, "Men");
  const id = created.body._id;
  assert.equal((await ctx.api("PATCH", `/products/${id}`, { body: { price: 45 }, token: staff.token })).body.price, 45);
  assert.equal((await ctx.api("DELETE", `/products/${id}`, { token: staff.token })).status, 403);
  assert.equal((await ctx.api("DELETE", `/products/${id}`, { token: admin.token })).status, 204);
});

test("only the admin can list users and change roles (not their own)", async () => {
  assert.equal((await ctx.api("GET", "/users", { token: staff.token })).status, 403);
  const list = await ctx.api("GET", "/users?role=customer", { token: admin.token });
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);

  const promoted = await ctx.api("PATCH", `/users/${customer.user._id}/role`, { token: admin.token, body: { role: "staff" } });
  assert.equal(promoted.body.role, "staff");
  assert.equal((await ctx.api("PATCH", `/users/${admin.user._id}/role`, { token: admin.token, body: { role: "customer" } })).status, 400);
  assert.equal((await ctx.api("PATCH", `/users/${customer.user._id}/role`, { token: admin.token, body: { role: "god" } })).status, 400);
  await ctx.api("PATCH", `/users/${customer.user._id}/role`, { token: admin.token, body: { role: "customer" } });
});

test("dashboard stats and reports are for admin and staff only", async () => {
  assert.equal((await ctx.api("GET", "/stats/overview", { token: customer.token })).status, 403);
  assert.equal((await ctx.api("GET", "/stats/overview", { token: staff.token })).status, 200);
  assert.equal((await ctx.api("POST", "/reports", { token: customer.token })).status, 403);
});

test("only the admin manages categories", async () => {
  assert.equal((await ctx.api("POST", "/categories", { token: staff.token, body: { name: "Shoes" } })).status, 403);
  const created = await ctx.api("POST", "/categories", { token: admin.token, body: { name: "Shoes & Bags" } });
  assert.equal(created.status, 201);
  assert.equal(created.body.slug, "shoes-bags");
});
