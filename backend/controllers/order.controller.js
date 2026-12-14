const mongoose = require("mongoose");
const Order = require("../models/order.model");
const Product = require("../models/product.model");
const User = require("../models/user.model");
const ApiError = require("../utils/ApiError");
const { paginate } = require("../utils/paginate");
const { notifyUser, notifyStaff } = require("../services/notification.service");
const queue = require("../jobs/queue");

const { STATUSES } = Order;
const isString = (v) => typeof v === "string" && v.trim() !== "";
const round2 = (n) => Math.round(n * 100) / 100;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Gives stock back: one update per product (order lines for the same product are summed first).
async function restoreStock(items) {
  const perProduct = new Map();
  for (const i of items) {
    const key = String(i.product);
    perProduct.set(key, (perProduct.get(key) || 0) + i.quantity);
  }
  for (const [product, quantity] of perProduct) {
    await Product.updateOne({ _id: product }, { $inc: { stock: quantity } });
  }
}

// Takes stock for every line; if any line can't be fulfilled, gives back what was taken.
async function reserveStock(lines) {
  const taken = [];
  for (const line of lines) {
    const ok = await Product.findOneAndUpdate(
      { _id: line.product, stock: { $gte: line.quantity } },
      { $inc: { stock: -line.quantity } }
    );
    if (!ok) {
      await restoreStock(taken);
      return line;
    }
    taken.push(line);
  }
  return null;
}

// Side effects that must not fail the request: they are logged instead.
const safely = (promise) => promise.catch((err) => console.error("Notification error:", err.message));

// POST /api/v1/orders  (logged in)
exports.create = async (req, res) => {
  const { items, shippingAddress, phone } = req.body;

  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw new ApiError(400, "Order must contain between 1 and 50 items");
  }
  if (!isString(shippingAddress) || !isString(phone)) throw new ApiError(400, "Shipping address and phone are required");
  if (!/^[0-9+\-\s]{7,20}$/.test(phone.trim())) throw new ApiError(400, "Phone number is not valid");

  // merge duplicate product+size lines
  const merged = new Map();
  for (const item of items) {
    const { productId, size, quantity } = item || {};
    if (!mongoose.isValidObjectId(productId) || !isString(size)) {
      throw new ApiError(400, "Each item needs a valid productId and size");
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new ApiError(400, "Quantity must be a whole number between 1 and 99");
    }
    const key = `${productId}:${size}`;
    const existing = merged.get(key);
    if (existing) existing.quantity += quantity;
    else merged.set(key, { productId: String(productId), size, quantity });
  }

  const products = await Product.find({ _id: { $in: [...new Set([...merged.values()].map((l) => l.productId))] } });
  const byId = new Map(products.map((p) => [String(p._id), p]));

  // prices always come from the database, never from the client
  const lines = [];
  for (const l of merged.values()) {
    const p = byId.get(l.productId);
    if (!p) throw new ApiError(404, "A product in your cart no longer exists");
    if (!p.sizes.includes(l.size)) throw new ApiError(400, `Size ${l.size} is not available for ${p.name}`);
    lines.push({ product: p._id, name: p.name, price: p.price, imageUrl: p.imageUrl, size: l.size, quantity: l.quantity });
  }

  // stock is per product, so reserve once per product with the combined quantity
  const perProduct = new Map();
  for (const l of lines) {
    const k = String(l.product);
    perProduct.set(k, { product: l.product, quantity: (perProduct.get(k)?.quantity || 0) + l.quantity });
  }
  const failed = await reserveStock([...perProduct.values()]);
  if (failed) throw new ApiError(409, `Not enough stock for ${byId.get(String(failed.product)).name}`);

  let order;
  try {
    order = await Order.create({
      user: req.user.id,
      items: lines,
      total: round2(lines.reduce((sum, l) => sum + l.price * l.quantity, 0)),
      shippingAddress,
      phone,
    });
  } catch (err) {
    await restoreStock([...perProduct.values()]);
    throw err;
  }

  res.status(201).json(order);

  // after the response: real-time alert to staff + background stock check
  safely(
    notifyStaff({
      type: "order_placed",
      message: `New order #${String(order._id).slice(-6)} — $${order.total.toFixed(2)}`,
      link: "/admin/orders",
      order: order._id,
    })
  );
  safely(queue.enqueue("low-stock-alert", { productIds: [...perProduct.keys()] }));
};

// GET /api/v1/orders/mine?page=&limit=  (logged in)
exports.mine = async (req, res) => {
  res.json(await paginate(Order, { user: req.user.id }, req.query, { defaultLimit: 10 }));
};

// GET /api/v1/orders?status=&from=&to=&search=&page=&limit=  (admin, staff)
exports.list = async (req, res) => {
  const { status, from, to, search } = req.query;
  const filter = {};
  if (typeof status === "string" && STATUSES.includes(status)) filter.status = status;

  const created = {};
  if (typeof from === "string" && !Number.isNaN(Date.parse(from))) created.$gte = new Date(from);
  if (typeof to === "string" && !Number.isNaN(Date.parse(to))) {
    const end = new Date(to);
    end.setUTCHours(23, 59, 59, 999); // "to" is inclusive
    created.$lte = end;
  }
  if (Object.keys(created).length) filter.createdAt = created;

  if (typeof search === "string" && search.trim()) {
    const re = new RegExp(escapeRegex(search.trim()), "i");
    const users = await User.find({ $or: [{ name: re }, { email: re }] }).select("_id").lean();
    filter.user = { $in: users.map((u) => u._id) };
  }

  res.json(await paginate(Order, filter, req.query, { defaultLimit: 10, populate: { path: "user", select: "name email" } }));
};

async function findOrder(id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, "Invalid order id");
  const order = await Order.findById(id);
  if (!order) throw new ApiError(404, "Order not found");
  return order;
}

// PATCH /api/v1/orders/:id/status  (admin, staff)
exports.updateStatus = async (req, res) => {
  const { status } = req.body;
  if (!STATUSES.includes(status)) throw new ApiError(400, `Status must be one of: ${STATUSES.join(", ")}`);
  const order = await findOrder(req.params.id);

  if (order.status === "cancelled" && status !== "cancelled") throw new ApiError(400, "Cancelled orders cannot be reopened");
  if (order.status === status) return res.json(order);
  if (status === "cancelled") await restoreStock(order.items);

  order.status = status;
  await order.save();
  res.json(order);

  safely(
    notifyUser(order.user, {
      type: "order_status",
      message: `Your order #${String(order._id).slice(-6)} is now ${status}`,
      link: "/orders",
      order: order._id,
    })
  );
};

// PATCH /api/v1/orders/:id/cancel  (owner, pending orders only)
exports.cancelMine = async (req, res) => {
  const order = await findOrder(req.params.id);
  if (String(order.user) !== String(req.user.id)) throw new ApiError(404, "Order not found");
  if (order.status !== "pending") throw new ApiError(400, "Only pending orders can be cancelled");

  await restoreStock(order.items);
  order.status = "cancelled";
  await order.save();
  res.json(order);
};
