// Background jobs (report generation), dashboard aggregation, health check and uploads.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const Product = require("../models/product.model");
const Order = require("../models/order.model");
const Report = require("../models/report.model");
const Job = require("../models/job.model");
const queue = require("../jobs/queue");
const { startTestServer, loginAs, makeCategories } = require("./helpers");

let ctx, admin, staff, customer;
before(async () => {
  ctx = await startTestServer("jobs");
  admin = await loginAs(ctx.api, "admin");
  staff = await loginAs(ctx.api, "staff");
  customer = await loginAs(ctx.api, "customer");
  const { men, women } = await makeCategories();
  const tee = await Product.create({ name: "Tee", price: 20, category: men._id, stock: 50 });
  const dress = await Product.create({ name: "Dress", price: 60, category: women._id, stock: 2 });
  const line = (p, quantity) => ({ product: p._id, name: p.name, price: p.price, size: "M", quantity });
  const base = { user: customer.user._id, shippingAddress: "x", phone: "1234567" };
  await Order.create([
    { ...base, items: [line(tee, 3)], total: 60 },
    { ...base, items: [line(tee, 1), line(dress, 1)], total: 80, status: "delivered" },
    { ...base, items: [line(dress, 1)], total: 60, status: "cancelled" },
  ]);
});
after(() => ctx.stop());

test("GET /api/health reports the database status", async () => {
  const res = await fetch(`${ctx.base}/api/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).db, "up");
});

test("dashboard overview aggregates revenue, statuses, top products and categories", async () => {
  const res = await ctx.api("GET", "/stats/overview?days=7", { token: staff.token });
  assert.equal(res.status, 200);
  const s = res.body;
  assert.equal(s.totals.revenue, 140); // cancelled order excluded
  assert.equal(s.totals.orders, 2);
  assert.equal(s.ordersByStatus.find((x) => x.status === "cancelled").count, 1);
  assert.equal(s.topProducts[0].name, "Tee");
  assert.equal(s.topProducts[0].quantity, 4);
  assert.deepEqual(s.revenueByCategory.map((c) => c.category), ["Men", "Women"]);
  assert.ok(s.revenueByDay.length >= 7);
  assert.equal(s.lowStock[0].name, "Dress");
});

test("POST /reports queues a job (202); the worker builds the report and notifies the requester", async () => {
  const res = await ctx.api("POST", "/reports", { token: admin.token, body: {} });
  assert.equal(res.status, 202);
  assert.equal(res.body.status, "queued");
  assert.equal(await Report.countDocuments(), 0); // nothing happened yet: it is asynchronous

  await queue.drain();
  const job = await ctx.api("GET", `/reports/jobs/${res.body.jobId}`, { token: admin.token });
  assert.equal(job.body.status, "completed");
  const reports = await ctx.api("GET", "/reports", { token: staff.token });
  assert.equal(reports.body.total, 1);
  assert.equal(reports.body.data[0].revenue, 140);
  assert.equal(reports.body.data[0].cancelledCount, 1);
  const inbox = await ctx.api("GET", "/notifications", { token: admin.token });
  assert.equal(inbox.body.data[0].type, "report_ready");
});

test("failed jobs are retried and then marked failed", async () => {
  queue.register("always-fails", async () => {
    throw new Error("boom");
  });
  await queue.enqueue("always-fails", {}, { maxAttempts: 2 });
  await queue.processNext();
  let job = await Job.findOne({ name: "always-fails" });
  assert.equal(job.status, "queued");
  await Job.updateOne({ _id: job._id }, { runAt: new Date() }); // skip the back-off delay
  await queue.processNext();
  job = await Job.findById(job._id);
  assert.equal(job.status, "failed");
  assert.equal(job.lastError, "boom");
});

test("image upload: staff only, images only", async () => {
  const send = (token, file) => {
    const form = new FormData();
    if (file) form.append("image", file.blob, file.name);
    else form.append("note", "no file here");
    return fetch(`${ctx.base}/api/v1/uploads/image`, { method: "POST", body: form, headers: token ? { authorization: `Bearer ${token}` } : {} });
  };
  assert.equal((await send(null)).status, 401);
  assert.equal((await send(customer.token)).status, 403);
  const text = { blob: new Blob(["hello"], { type: "text/plain" }), name: "a.txt" };
  assert.equal((await send(staff.token, text)).status, 400);
  assert.equal((await send(staff.token)).status, 400);
});
