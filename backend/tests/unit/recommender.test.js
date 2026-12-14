// Unit tests for the recommendation engine (pure functions, no database needed).
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { tokenize, buildModel, similarTo, recommendForUser } = require("../../ml/recommender");

const products = [
  { _id: "tee1", name: "White T-Shirt", description: "soft cotton tee", price: 20, category: "Men", stock: 5 },
  { _id: "tee2", name: "Black Graphic Tee", description: "graphic print t-shirt", price: 25, category: "Men", stock: 5 },
  { _id: "pant1", name: "Wide Sweatpants", description: "relaxed wide pants", price: 40, category: "Men", stock: 5 },
  { _id: "pant2", name: "Oversized Joggers", description: "relaxed jogger pants", price: 45, category: "Men", stock: 5 },
  { _id: "dress", name: "Summer Dress", description: "light floral dress", price: 60, category: "Women", stock: 0 },
];

describe("tokenize", () => {
  test("lowercases, removes stopwords, stems plurals and merges synonyms", () => {
    assert.deepEqual(tokenize("The Wide Jeans and T-Shirts"), ["wide", "jean", "tshirt"]);
    assert.equal(tokenize("tee")[0], tokenize("T-Shirt")[0]);
    assert.equal(tokenize("jogger")[0], tokenize("sweatpants")[0]);
  });
});

describe("content-based similarity", () => {
  const model = buildModel({ products });

  test("a tee is closest to the other tee, a pant to the other pant", () => {
    assert.equal(similarTo(model, "tee1", 1)[0].product._id, "tee2");
    assert.equal(similarTo(model, "pant1", 1)[0].product._id, "pant2");
  });

  test("never recommends the product itself or out-of-stock items", () => {
    const ids = similarTo(model, "tee1", 10).map((r) => r.product._id);
    assert.ok(!ids.includes("tee1"));
    assert.ok(!ids.includes("dress"));
  });

  test("scores are sorted, explained, and unknown ids return null", () => {
    const items = similarTo(model, "tee1", 3);
    for (let i = 1; i < items.length; i++) assert.ok(items[i - 1].score >= items[i].score);
    assert.ok(items[0].matchedTerms.includes("tshirt"));
    assert.equal(similarTo(model, "nope"), null);
  });
});

describe("collaborative filtering", () => {
  const orders = [
    { items: [{ product: "tee1", quantity: 1 }, { product: "pant1", quantity: 1 }] },
    { items: [{ product: "tee1", quantity: 1 }, { product: "pant1", quantity: 2 }] },
    { items: [{ product: "tee2", quantity: 1 }] },
  ];
  const model = buildModel({ products, orders });

  test("products bought together get a boost and are labelled", () => {
    const top = similarTo(model, "tee1", 1)[0];
    assert.equal(top.product._id, "pant1");
    assert.equal(top.reason, "bought_together");
  });

  test("personalised list skips owned products and follows the user's taste", () => {
    const { strategy, items } = recommendForUser(model, new Map([["tee1", 1]]), 3);
    assert.equal(strategy, "personalized");
    assert.ok(!items.some((i) => i.product._id === "tee1"));
    assert.ok(items.every((i) => i.product.stock > 0));
  });

  test("users without history get the most popular products", () => {
    const { strategy, items } = recommendForUser(model, new Map(), 2);
    assert.equal(strategy, "popular");
    assert.equal(items[0].product._id, "pant1");
  });
});

test("small catalogues are padded with popular products", () => {
  const model = buildModel({ products: products.slice(0, 2) });
  assert.equal(similarTo(model, "tee1", 4).length, 1);
});

describe("variety sampling (home page refresh)", () => {
  const { sampleVaried, recommendVaried } = require("../../ml/recommender");
  const ranked = ["a", "b", "c", "d", "e", "f", "g", "h"];

  test("returns the requested number of distinct items, kept in ranking order", () => {
    const picked = sampleVaried(ranked, 4);
    assert.equal(picked.length, 4);
    assert.equal(new Set(picked).size, 4);
    assert.deepEqual(picked, [...picked].sort((x, y) => ranked.indexOf(x) - ranked.indexOf(y)));
  });

  test("different calls give different selections, better-ranked items come up more often", () => {
    const seen = new Map();
    const selections = new Set();
    for (let i = 0; i < 300; i += 1) {
      const picked = sampleVaried(ranked, 4);
      selections.add(picked.join());
      for (const p of picked) seen.set(p, (seen.get(p) || 0) + 1);
    }
    assert.ok(selections.size > 5);
    assert.ok(seen.get("a") > seen.get("h"));
  });

  test("recommendVaried works for guests and never returns more than exist", () => {
    const model = buildModel({ products });
    const out = recommendVaried(model, new Map(), 3, () => 0);
    assert.equal(out.strategy, "popular");
    assert.equal(out.items.length, 3);
    assert.equal(recommendVaried(model, new Map(), 12).items.length, 4); // the dress is out of stock
  });
});
