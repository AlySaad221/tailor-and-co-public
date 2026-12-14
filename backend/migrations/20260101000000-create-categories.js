// v1 stored the category as a plain string on each product ("Men").
// This migration creates a "categories" collection and makes product.category a reference to it.
const DEFAULTS = [
  { name: "Men", description: "Menswear" },
  { name: "Women", description: "Womenswear" },
  { name: "Kids", description: "Clothes for kids" },
];
const slugify = (t) => String(t).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

module.exports = {
  async up(db) {
    const products = db.collection("products");
    const categories = db.collection("categories");

    const used = await products.distinct("category", { category: { $type: "string" } });
    const names = [...new Set([...DEFAULTS.map((d) => d.name), ...used])];
    const now = new Date();
    for (const name of names) {
      const description = DEFAULTS.find((d) => d.name === name)?.description;
      await categories.updateOne(
        { slug: slugify(name) },
        { $setOnInsert: { name, slug: slugify(name), description, createdAt: now, updatedAt: now } },
        { upsert: true }
      );
    }
    for (const name of used) {
      const category = await categories.findOne({ slug: slugify(name) });
      await products.updateMany({ category: name }, { $set: { category: category._id } });
    }
    await products.updateMany({}, { $unset: { size: "" } }); // old single-size field
    await categories.createIndex({ name: 1 }, { unique: true });
    await categories.createIndex({ slug: 1 }, { unique: true });
  },

  async down(db) {
    const products = db.collection("products");
    for (const category of await db.collection("categories").find().toArray()) {
      await products.updateMany({ category: category._id }, { $set: { category: category.name } });
    }
    await db.collection("categories").drop().catch(() => {});
  },
};
