// Products: server-side pagination, multi-criteria filters, validation and foreign-key rules.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const Product = require("../models/product.model");
const Order = require("../models/order.model");
const { startTestServer, loginAs, makeCategories } = require("./helpers");

let ctx, admin, customer, cats;
before(async () => {
  ctx = await startTestServer("products");
  admin = await loginAs(ctx.api, "admin");
  customer = await loginAs(ctx.api, "customer");
  cats = await makeCategories();
  const docs = [];
  for (let i = 1; i <= 15; i += 1) {
    docs.push({ name: `Shirt ${String(i).padStart(2, "0")}`, description: "cotton", price: i * 10, category: cats.men._id, stock: i % 5 });
  }
  docs.push({ name: "Denim Skirt", description: "blue denim", price: 55, category: cats.women._id, stock: 3 });
  await Product.insertMany(docs);
});
after(() => ctx.stop());

test("list is paginated on the server", async () => {
  const page1 = await ctx.api("GET", "/products?limit=6&sort=name");
  assert.equal(page1.status, 200);
  assert.equal(page1.body.data.length, 6);
  assert.equal(page1.body.total, 16);
  assert.equal(page1.body.totalPages, 3);
  const page3 = await ctx.api("GET", "/products?limit=6&page=3&sort=name");
  assert.equal(page3.body.data.length, 4);
  assert.equal(page3.body.data[0].category.name, "Men"); // category is populated
});

test("filters combine: category slug + price range + in stock + search + sort", async () => {
  const q = "/products?category=men&minPrice=50&maxPrice=100&inStock=true&sort=price_desc&limit=50";
  const res = await ctx.api("GET", q);
  // prices 50..100 => shirts 5..10, minus stock 0 (shirts 5 and 10)
  assert.deepEqual(res.body.data.map((p) => p.price), [90, 80, 70, 60]);
  assert.deepEqual((await ctx.api("GET", "/products?search=denim")).body.data.map((p) => p.name), ["Denim Skirt"]);
  assert.equal((await ctx.api("GET", "/products?search=.*")).body.total, 0); // regex characters are escaped
  assert.equal((await ctx.api("GET", "/products?category=unknown")).body.total, 0);
});

test("validation errors return 400 with details; bad ids return 400; unknown ids 404", async () => {
  const res = await ctx.api("POST", "/products", { token: admin.token, body: { name: "", price: -1, category: cats.men.id } });
  assert.equal(res.status, 400);
  assert.ok(res.body.details.price);
  assert.equal((await ctx.api("GET", "/products/abc")).status, 400);
  assert.equal((await ctx.api("GET", "/products/507f1f77bcf86cd799439011")).status, 404);
});

test("foreign keys: the category must exist", async () => {
  const res = await ctx.api("POST", "/products", { token: admin.token, body: { name: "X", price: 1, category: "507f1f77bcf86cd799439011" } });
  assert.equal(res.status, 400);
  const p = await Product.findOne({ name: "Shirt 01" });
  const upd = await ctx.api("PATCH", `/products/${p.id}`, { token: admin.token, body: { category: "507f1f77bcf86cd799439011" } });
  assert.equal(upd.status, 400);
});

test("foreign keys: products in orders and categories with products cannot be deleted (409)", async () => {
  const p = await Product.findOne({ name: "Shirt 02" });
  await Order.create({ user: customer.user._id, items: [{ product: p._id, name: p.name, price: p.price, size: "M", quantity: 1 }], total: p.price, shippingAddress: "x", phone: "1234567" });
  assert.equal((await ctx.api("DELETE", `/products/${p.id}`, { token: admin.token })).status, 409);
  assert.equal((await ctx.api("DELETE", `/categories/${cats.men.id}`, { token: admin.token })).status, 409);
});

test("HTML is stripped from input (XSS)", async () => {
  const res = await ctx.api("POST", "/products", {
    token: admin.token,
    body: { name: "<img src=x onerror=alert(1)>Safe Tee", description: "<script>alert(1)</script>nice", price: 10, category: cats.men.id },
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.name, "Safe Tee");
  assert.equal(res.body.description, "nice");
});

test("categories list includes product counts", async () => {
  const res = await ctx.api("GET", "/categories");
  const women = res.body.find((c) => c.slug === "women");
  assert.equal(women.productCount, 1);
});
