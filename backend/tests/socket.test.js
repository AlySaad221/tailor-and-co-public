// Real-time notifications over WebSockets (Socket.IO).
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { io } = require("socket.io-client");
const Product = require("../models/product.model");
const { startTestServer, loginAs, makeCategories } = require("./helpers");

let ctx, staff, customer, product;
before(async () => {
  ctx = await startTestServer("socket");
  staff = await loginAs(ctx.api, "staff");
  customer = await loginAs(ctx.api, "customer");
  const { men } = await makeCategories();
  product = await Product.create({ name: "Tee", price: 20, category: men._id, sizes: ["M"], stock: 20 });
});
after(() => ctx.stop());

const connect = (token) =>
  new Promise((resolve, reject) => {
    const socket = io(ctx.base, { auth: { token }, transports: ["websocket"], reconnection: false });
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", (err) => {
      socket.close();
      reject(err);
    });
  });

const nextNotification = (socket) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("no notification received")), 3000);
    socket.once("notification", (n) => {
      clearTimeout(timer);
      resolve(n);
    });
  });

test("connections without a valid token are refused", async () => {
  await assert.rejects(connect("garbage"), /Not authorized/);
});

test("staff receive new orders live, and the customer receives status changes live", async () => {
  const staffSocket = await connect(staff.token);
  const customerSocket = await connect(customer.token);
  try {
    const forStaff = nextNotification(staffSocket);
    const order = await ctx.api("POST", "/orders", {
      token: customer.token,
      body: { shippingAddress: "1 St", phone: "1234567", items: [{ productId: product.id, size: "M", quantity: 1 }] },
    });
    assert.equal((await forStaff).type, "order_placed");

    const forCustomer = nextNotification(customerSocket);
    await ctx.api("PATCH", `/orders/${order.body._id}/status`, { token: staff.token, body: { status: "shipped" } });
    const n = await forCustomer;
    assert.equal(n.type, "order_status");
    assert.match(n.message, /shipped/);
  } finally {
    staffSocket.close();
    customerSocket.close();
  }
});
