const mongoose = require("mongoose");
const { loadModel, purchaseHistory } = require("../ml/model-store");
const { similarTo, recommendForUser, recommendVaried, modelInfo } = require("../ml/recommender");

const parseLimit = (value, fallback = 4) => {
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) ? fallback : Math.min(Math.max(n, 1), 12);
};

// GET /api/v1/products/:id/similar
exports.similar = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid product id" });
  }
  const items = similarTo(await loadModel(), req.params.id, parseLimit(req.query.limit));
  if (!items) return res.status(404).json({ error: "Product not found" });
  res.json(items);
};

// GET /api/v1/recommendations?limit=&variety=1  (works for guests too: they get the popular products)
// The model is rebuilt whenever products or orders change, so every request uses the latest data.
// variety=1 draws a fresh selection from the best candidates on every call (used by the home page).
exports.forUser = async (req, res) => {
  const history = req.user ? await purchaseHistory(req.user.id) : new Map();
  const model = await loadModel();
  const limit = parseLimit(req.query.limit);
  res.set("Cache-Control", "no-store"); // never serve a cached list after a refresh
  res.json(req.query.variety === "1" ? recommendVaried(model, history, limit) : recommendForUser(model, history, limit));
};

// GET /api/v1/recommendations/info  (size of the model, handy for the demo and the report)
exports.info = async (req, res) => {
  res.json(modelInfo(await loadModel()));
};
