// Products added by hand (e.g. in Compass) before stock and sizes existed get default values,
// so they can be ordered and recommended.
module.exports = {
  async up(db) {
    const products = db.collection("products");
    await products.updateMany({ $or: [{ stock: { $exists: false } }, { stock: null }] }, { $set: { stock: 10 } });
    await products.updateMany(
      { $or: [{ sizes: { $exists: false } }, { sizes: { $size: 0 } }] },
      { $set: { sizes: ["S", "M", "L", "XL"] } }
    );
  },
  async down() {
    // nothing to undo: the defaults are valid data
  },
};
