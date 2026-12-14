/**
 * Recommendation engine for Tailor & Co. Runs fully inside the API: no external services.
 *
 * 1. Content-based filtering
 *    Each product becomes a text document (name x3, category x2, description, price tier).
 *    Documents are turned into TF-IDF vectors and compared with cosine similarity.
 *      tf-idf(term, product) = (1 + ln tf) * (ln((N + 1) / (df + 1)) + 1)
 *
 * 2. Collaborative filtering (item-item)
 *    From non-cancelled orders we count how often two products are bought together,
 *    normalised like a cosine:  co(i, j) / sqrt(orders(i) * orders(j))
 *
 * 3. Hybrid score for "similar products"
 *      score = (1 - w) * content + w * collaborative      (w = 0.4 when product i has order history, else 0)
 *
 * 4. Personalised "for you"
 *    The user profile is the sum of the TF-IDF vectors of the products they bought (weighted by quantity).
 *      score = 0.7 * cosine(profile, product) + 0.3 * average collaborative score
 *    Users without history get the most popular in-stock products.
 */

const SIMILAR_COLLAB_WEIGHT = 0.4;
const PERSONAL_COLLAB_WEIGHT = 0.3;

const STOPWORDS = new Set([
  "a", "an", "the", "and", "with", "of", "in", "on", "for", "to", "is", "it", "its", "your", "you", "from", "by", "at", "as", "or",
]);

// Small domain vocabulary so different words for the same garment match.
const SYNONYMS = { tee: "tshirt", sweatpant: "pant", jogger: "pant", trouser: "pant" };
const TIER_TERMS = new Set(["pricelow", "pricemid", "pricehigh"]);

const round4 = (n) => Math.round(n * 10000) / 10000;

function stem(word) {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/t-shirt/g, "tshirt")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w))
    .map((w) => {
      const s = stem(w);
      return SYNONYMS[s] || s;
    });
}

function repeat(tokens, times) {
  return Array.from({ length: times }, () => tokens).flat();
}

function priceTiers(products) {
  const prices = products.map((p) => p.price).sort((a, b) => a - b);
  const n = prices.length;
  const lowCut = prices[Math.floor((n - 1) / 3)];
  const highCut = prices[Math.floor((2 * (n - 1)) / 3)];
  return (price) => (price <= lowCut ? "pricelow" : price <= highCut ? "pricemid" : "pricehigh");
}

function normalize(vec) {
  let sum = 0;
  for (const w of vec.values()) sum += w * w;
  const norm = Math.sqrt(sum) || 1;
  for (const [term, w] of vec) vec.set(term, w / norm);
  return vec;
}

function cosine(a, b) {
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [term, w] of small) {
    const other = big.get(term);
    if (other) dot += w * other;
  }
  return dot;
}

function sharedTerms(a, b, n = 3) {
  const shared = [];
  for (const [term, w] of a) {
    const other = b.get(term);
    if (other && !TIER_TERMS.has(term)) shared.push([term, w * other]);
  }
  return shared.sort((x, y) => y[1] - x[1]).slice(0, n).map(([term]) => term);
}

// Products saved without a stock value (older data) count as available.
const inStock = (p) => !(Number(p.stock) <= 0);

const publicProduct = (p) => ({
  _id: p._id,
  name: p.name,
  description: p.description,
  price: p.price,
  category: p.category,
  sizes: p.sizes,
  stock: p.stock,
  imageUrl: p.imageUrl,
});

/**
 * products: [{ _id, name, description, price, category, stock, ... }]
 * orders:   [{ items: [{ product, quantity }] }]  (cancelled orders must already be removed)
 */
function buildModel({ products, orders = [] }) {
  const byId = new Map(products.map((p) => [String(p._id), { ...p, _id: String(p._id) }]));
  const tier = priceTiers(products);

  const counts = new Map();
  const df = new Map();
  for (const [id, p] of byId) {
    const tokens = [
      ...repeat(tokenize(p.name), 3),
      ...repeat(tokenize(p.category), 2),
      ...tokenize(p.description),
      tier(p.price),
    ];
    const tf = new Map();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    counts.set(id, tf);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }

  const N = byId.size;
  const vectors = new Map();
  for (const [id, tf] of counts) {
    const vec = new Map();
    for (const [t, c] of tf) {
      const idf = Math.log((N + 1) / (df.get(t) + 1)) + 1;
      vec.set(t, (1 + Math.log(c)) * idf);
    }
    vectors.set(id, normalize(vec));
  }

  const popularity = new Map();
  const orderCount = new Map();
  const co = new Map();
  for (const order of orders) {
    const ids = [];
    for (const item of order.items || []) {
      const id = String(item.product);
      if (!byId.has(id)) continue;
      popularity.set(id, (popularity.get(id) || 0) + (item.quantity || 1));
      if (!ids.includes(id)) ids.push(id);
    }
    for (const a of ids) {
      orderCount.set(a, (orderCount.get(a) || 0) + 1);
      for (const b of ids) {
        if (a === b) continue;
        if (!co.has(a)) co.set(a, new Map());
        co.get(a).set(b, (co.get(a).get(b) || 0) + 1);
      }
    }
  }

  return { products: byId, vectors, popularity, orderCount, co, vocabulary: df.size };
}

function collaborative(model, i, j) {
  const c = model.co.get(i)?.get(j) || 0;
  if (!c) return 0;
  return c / Math.sqrt(model.orderCount.get(i) * model.orderCount.get(j));
}

function popularFill(model, exclude, limit) {
  return [...model.products.values()]
    .filter((p) => inStock(p) && !exclude.has(p._id))
    .sort(
      (a, b) =>
        (model.popularity.get(b._id) || 0) - (model.popularity.get(a._id) || 0) ||
        new Date(b.createdAt || 0) - new Date(a.createdAt || 0) ||
        a.name.localeCompare(b.name)
    )
    .slice(0, limit)
    .map((p) => ({ product: publicProduct(p), score: 0, reason: "popular", matchedTerms: [] }));
}

const byScore = (model) => (a, b) =>
  b.score - a.score ||
  (model.popularity.get(b.id) || 0) - (model.popularity.get(a.id) || 0) ||
  model.products.get(a.id).name.localeCompare(model.products.get(b.id).name);

/** Products similar to one product. Returns null when the product is not in the model. */
function similarTo(model, productId, limit = 4) {
  const id = String(productId);
  const base = model.vectors.get(id);
  if (!base) return null;

  const w = model.orderCount.get(id) ? SIMILAR_COLLAB_WEIGHT : 0;
  const scored = [];
  for (const [other, vec] of model.vectors) {
    if (other === id || !inStock(model.products.get(other))) continue;
    const content = cosine(base, vec);
    const collab = collaborative(model, id, other);
    const score = (1 - w) * content + w * collab;
    if (score > 0) scored.push({ id: other, score, content, collab });
  }

  const items = scored
    .sort(byScore(model))
    .slice(0, limit)
    .map((s) => ({
      product: publicProduct(model.products.get(s.id)),
      score: round4(s.score),
      reason: w * s.collab >= (1 - w) * s.content && s.collab > 0 ? "bought_together" : "similar",
      matchedTerms: sharedTerms(base, model.vectors.get(s.id)),
    }));

  if (items.length < limit) {
    const exclude = new Set([id, ...items.map((i) => i.product._id)]);
    items.push(...popularFill(model, exclude, limit - items.length));
  }
  return items;
}

/** history: Map(productId -> quantity). Returns { strategy, items }. */
function recommendForUser(model, history, limit = 4) {
  const owned = new Set();
  const profile = new Map();
  for (const [pid, qty] of history || []) {
    const id = String(pid);
    const vec = model.vectors.get(id);
    if (!vec) continue;
    owned.add(id);
    for (const [term, weight] of vec) profile.set(term, (profile.get(term) || 0) + weight * (qty || 1));
  }

  if (owned.size === 0) {
    return { strategy: "popular", items: popularFill(model, new Set(), limit) };
  }
  normalize(profile);

  const scored = [];
  for (const [id, vec] of model.vectors) {
    if (owned.has(id) || !inStock(model.products.get(id))) continue;
    let collab = 0;
    for (const i of owned) collab += collaborative(model, i, id);
    collab /= owned.size;
    const content = cosine(profile, vec);
    const score = (1 - PERSONAL_COLLAB_WEIGHT) * content + PERSONAL_COLLAB_WEIGHT * collab;
    if (score > 0) scored.push({ id, score });
  }

  const items = scored
    .sort(byScore(model))
    .slice(0, limit)
    .map((s) => ({
      product: publicProduct(model.products.get(s.id)),
      score: round4(s.score),
      reason: "for_you",
      matchedTerms: sharedTerms(profile, model.vectors.get(s.id)),
    }));

  if (items.length < limit) {
    const exclude = new Set([...owned, ...items.map((i) => i.product._id)]);
    items.push(...popularFill(model, exclude, limit - items.length));
  }
  return { strategy: "personalized", items };
}

/**
 * Variety for the home page: instead of always showing the same top N, take a larger pool of good
 * candidates (3x) and draw N of them at random, favouring the better-ranked ones (weight 1 / rank).
 * Every page load therefore shows a fresh but still relevant selection.
 * rng is injectable so tests can make it deterministic.
 */
function sampleVaried(items, limit, rng = Math.random) {
  const pool = items.map((item, rank) => ({ item, rank, weight: 1 / (rank + 1) }));
  const picked = [];
  while (picked.length < limit && pool.length) {
    const total = pool.reduce((sum, p) => sum + p.weight, 0);
    let r = rng() * total;
    let index = 0;
    while (index < pool.length - 1 && (r -= pool[index].weight) > 0) index += 1;
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked.sort((a, b) => a.rank - b.rank).map((p) => p.item);
}

function recommendVaried(model, history, limit = 4, rng = Math.random) {
  const ranked = recommendForUser(model, history, limit * 3);
  return { ...ranked, items: sampleVaried(ranked.items, limit, rng) };
}

function modelInfo(model) {
  let pairs = 0;
  for (const row of model.co.values()) pairs += row.size;
  return {
    products: model.products.size,
    vocabulary: model.vocabulary,
    productsWithOrders: model.orderCount.size,
    coPurchasePairs: pairs / 2,
  };
}

module.exports = { tokenize, buildModel, similarTo, recommendForUser, recommendVaried, sampleVaried, modelInfo, cosine };
