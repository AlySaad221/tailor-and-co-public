// The jobs this app runs in the background.
const Order = require("../models/order.model");
const Product = require("../models/product.model");
const Report = require("../models/report.model");
const { notifyUser, notifyStaff } = require("../services/notification.service");
const queue = require("./queue");

const LOW_STOCK = Number(process.env.LOW_STOCK_THRESHOLD) || 5;

// Builds a sales report for [from, to) with one aggregation pipeline.
async function salesReport({ from, to, requestedBy } = {}) {
  const periodEnd = to ? new Date(to) : new Date();
  const periodStart = from ? new Date(from) : new Date(periodEnd.getTime() - 24 * 60 * 60 * 1000);
  const range = { createdAt: { $gte: periodStart, $lt: periodEnd } };

  const [summary] = await Order.aggregate([
    { $match: range },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              ordersCount: { $sum: { $cond: [{ $ne: ["$status", "cancelled"] }, 1, 0] } },
              cancelledCount: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
              revenue: { $sum: { $cond: [{ $ne: ["$status", "cancelled"] }, "$total", 0] } },
            },
          },
        ],
        products: [
          { $match: { status: { $ne: "cancelled" } } },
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
        ],
      },
    },
  ]);

  const totals = summary.totals[0] || { ordersCount: 0, cancelledCount: 0, revenue: 0 };
  const report = await Report.create({
    periodStart,
    periodEnd,
    ordersCount: totals.ordersCount,
    cancelledCount: totals.cancelledCount,
    revenue: Math.round(totals.revenue * 100) / 100,
    itemsSold: summary.products.reduce((sum, p) => sum + p.quantity, 0),
    topProducts: summary.products.slice(0, 5).map((p) => ({
      product: p._id,
      name: p.name,
      quantity: p.quantity,
      revenue: Math.round(p.revenue * 100) / 100,
    })),
    requestedBy,
  });

  const message = `Sales report ready: ${report.ordersCount} orders, $${report.revenue.toFixed(2)} revenue`;
  if (requestedBy) await notifyUser(requestedBy, { type: "report_ready", message, link: "/admin/reports" });
  else await notifyStaff({ type: "report_ready", message, link: "/admin/reports" });
  return { reportId: String(report._id) };
}

// Checks the products of an order and warns admin + staff about the ones running low.
async function lowStockAlert({ productIds = [] } = {}) {
  const low = await Product.find({ _id: { $in: productIds }, stock: { $lte: LOW_STOCK } }).select("name stock").lean();
  for (const p of low) {
    await notifyStaff({
      type: "low_stock",
      message: p.stock === 0 ? `${p.name} is out of stock` : `Low stock: ${p.name} (${p.stock} left)`,
      link: "/admin/products",
    });
  }
  return { alerted: low.length };
}

function registerJobs() {
  queue.register("sales-report", salesReport);
  queue.register("low-stock-alert", lowStockAlert);
}

module.exports = { registerJobs, salesReport, lowStockAlert, LOW_STOCK };
