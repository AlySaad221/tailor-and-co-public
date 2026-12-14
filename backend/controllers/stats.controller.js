const Order = require("../models/order.model");
const Product = require("../models/product.model");
const User = require("../models/user.model");
const { LOW_STOCK } = require("../jobs/handlers");

const DAY = 24 * 60 * 60 * 1000;

// GET /api/v1/stats/overview?days=30   (admin, staff)
// Aggregated metrics for the dashboard charts, computed in MongoDB.
exports.overview = async (req, res) => {
  const days = Math.min(Math.max(Number.parseInt(req.query.days, 10) || 30, 7), 365);
  const since = new Date(Date.now() - days * DAY);
  since.setUTCHours(0, 0, 0, 0);
  const notCancelled = { status: { $ne: "cancelled" } };

  const [totals, byStatus, revenueByDay, topProducts, revenueByCategory, customers, products, lowStock] = await Promise.all([
    Order.aggregate([
      { $match: { ...notCancelled, createdAt: { $gte: since } } },
      { $group: { _id: null, revenue: { $sum: "$total" }, orders: { $sum: 1 }, avgOrder: { $avg: "$total" } } },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: { ...notCancelled, createdAt: { $gte: since } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          revenue: { $sum: "$total" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: { ...notCancelled, createdAt: { $gte: since } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.product",
          name: { $first: "$items.name" },
          quantity: { $sum: "$items.quantity" },
          revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } },
        },
      },
      { $sort: { quantity: -1 } },
      { $limit: 5 },
    ]),
    // orders -> products -> categories (two $lookup joins)
    Order.aggregate([
      { $match: { ...notCancelled, createdAt: { $gte: since } } },
      { $unwind: "$items" },
      { $lookup: { from: "products", localField: "items.product", foreignField: "_id", as: "product" } },
      { $unwind: "$product" },
      { $lookup: { from: "categories", localField: "product.category", foreignField: "_id", as: "category" } },
      { $unwind: "$category" },
      { $group: { _id: "$category.name", revenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } } } },
      { $sort: { revenue: -1 } },
    ]),
    User.countDocuments({ role: "customer" }),
    Product.countDocuments(),
    Product.find({ stock: { $lte: LOW_STOCK } }).select("name stock").sort({ stock: 1 }).limit(10).lean(),
  ]);

  // fill missing days with 0 so the line chart has one point per day
  const byDay = new Map(revenueByDay.map((d) => [d._id, d]));
  const series = [];
  for (let t = since.getTime(); t <= Date.now(); t += DAY) {
    const key = new Date(t).toISOString().slice(0, 10);
    const d = byDay.get(key);
    series.push({ date: key, revenue: Math.round((d?.revenue || 0) * 100) / 100, orders: d?.orders || 0 });
  }

  const t = totals[0] || { revenue: 0, orders: 0, avgOrder: 0 };
  res.json({
    days,
    totals: {
      revenue: Math.round(t.revenue * 100) / 100,
      orders: t.orders,
      avgOrder: Math.round((t.avgOrder || 0) * 100) / 100,
      customers,
      products,
    },
    ordersByStatus: byStatus.map((s) => ({ status: s._id, count: s.count })),
    revenueByDay: series,
    topProducts: topProducts.map((p) => ({ productId: p._id, name: p.name, quantity: p.quantity, revenue: Math.round(p.revenue * 100) / 100 })),
    revenueByCategory: revenueByCategory.map((c) => ({ category: c._id, revenue: Math.round(c.revenue * 100) / 100 })),
    lowStock,
  });
};
