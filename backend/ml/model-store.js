// Loads products and orders from MongoDB, builds the recommender model and caches it.
// The cache key changes whenever a product or an order changes, so the model is rebuilt only when needed.
const Product = require("../models/product.model");
const Order = require("../models/order.model");
const Category = require("../models/category.model");
const { buildModel } = require("./recommender");

let cached = { key: null, model: null };

async function cacheKey() {
  const [productCount, lastProduct, orderCount, lastOrder] = await Promise.all([
    Product.countDocuments(),
    Product.findOne().sort({ updatedAt: -1 }).select("updatedAt").lean(),
    Order.countDocuments(),
    Order.findOne().sort({ updatedAt: -1 }).select("updatedAt").lean(),
  ]);
  return [productCount, lastProduct?.updatedAt?.getTime?.(), orderCount, lastOrder?.updatedAt?.getTime?.()].join(":");
}

async function loadModel() {
  const key = await cacheKey();
  if (cached.key === key && cached.model) return cached.model;

  const [products, orders, categories] = await Promise.all([
    Product.find().lean(),
    Order.find({ status: { $ne: "cancelled" } }).select("items.product items.quantity").lean(),
    Category.find().select("name").lean(),
  ]);
  // the recommender works on text, so it gets the category name instead of the reference
  // (works with both a category reference and an old plain-text category that was not migrated yet)
  const names = new Map(categories.map((c) => [String(c._id), c.name]));
  const flat = products.map((p) => ({ ...p, category: names.get(String(p.category)) ?? (typeof p.category === "string" ? p.category : "") }));
  cached = { key, model: buildModel({ products: flat, orders }) };
  return cached.model;
}

// Map(productId -> quantity) of everything a user bought in non-cancelled orders.
async function purchaseHistory(userId) {
  const orders = await Order.find({ user: userId, status: { $ne: "cancelled" } }).select("items.product items.quantity").lean();
  const history = new Map();
  for (const order of orders) {
    for (const item of order.items) {
      const id = String(item.product);
      history.set(id, (history.get(id) || 0) + item.quantity);
    }
  }
  return history;
}

module.exports = { loadModel, purchaseHistory };
