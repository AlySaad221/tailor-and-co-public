// Runs every time the server starts, so the app works even if nobody ran `npm run migrate` / `npm run seed`:
//  1. makes sure the default categories exist (otherwise the "Add product" form has no category to choose)
//  2. converts old products whose category is plain text ("Men") into a reference to a category
//  3. gives products saved without stock / sizes a default value
//  4. creates the three demo accounts (admin / staff / customer) if they are missing (DEMO_ACCOUNTS=false turns this off)
// Every step is idempotent: running it again changes nothing.
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

// the test accounts listed in the README (one per role); created only if missing
const DEMO_ACCOUNTS = [
  { name: "Store Admin", email: process.env.ADMIN_EMAIL || "admin@tailorandco.example", password: process.env.ADMIN_PASSWORD || "Admin@123", role: "admin" },
  { name: "Sara Staff", email: "staff@tailorandco.example", password: "Staff@123", role: "staff" },
  { name: "Omar Customer", email: "customer@tailorandco.example", password: "Customer@123", role: "customer", phone: "+20 100 123 4567", address: "12 Tahrir St, Cairo" },
];

const DEFAULT_CATEGORIES = [
  { name: "Men", description: "Menswear" },
  { name: "Women", description: "Womenswear" },
  { name: "Kids", description: "Clothes for kids" },
];
const slugify = (t) => String(t).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

async function bootstrapData() {
  const db = mongoose.connection.db;
  const categories = db.collection("categories");
  const products = db.collection("products");
  const now = new Date();

  const ensureCategory = async (name, description) => {
    const slug = slugify(name);
    if (!slug) return null;
    await categories.updateOne(
      { slug },
      { $setOnInsert: { name: String(name).trim(), slug, description, createdAt: now, updatedAt: now } },
      { upsert: true }
    );
    return categories.findOne({ slug });
  };

  for (const c of DEFAULT_CATEGORIES) await ensureCategory(c.name, c.description);

  let converted = 0;
  for (const name of await products.distinct("category", { category: { $type: "string" } })) {
    const category = await ensureCategory(name);
    if (!category) continue;
    const r = await products.updateMany({ category: name }, { $set: { category: category._id } });
    converted += r.modifiedCount;
  }

  // products with no category at all go to the first default one
  const fallback = await categories.findOne({ slug: "men" });
  const noCategory = await products.updateMany(
    { $or: [{ category: { $exists: false } }, { category: null }] },
    { $set: { category: fallback._id } }
  );

  const stock = await products.updateMany({ $or: [{ stock: { $exists: false } }, { stock: null }] }, { $set: { stock: 10 } });
  const sizes = await products.updateMany(
    { $or: [{ sizes: { $exists: false } }, { sizes: { $size: 0 } }] },
    { $set: { sizes: ["S", "M", "L", "XL"] } }
  );

  if (process.env.NODE_ENV !== "production" && process.env.DEMO_ACCOUNTS !== "false") {
    const users = db.collection("users");
    for (const { password, ...account } of DEMO_ACCOUNTS) {
      const email = account.email.toLowerCase();
      if (await users.findOne({ email })) continue;
      await users.insertOne({ ...account, email, password: await bcrypt.hash(password, 12), createdAt: now, updatedAt: now });
      console.log(`👤 Demo ${account.role} account created: ${email}`);
    }
  }

  const fixed = converted + noCategory.modifiedCount + stock.modifiedCount + sizes.modifiedCount;
  if (fixed) console.log(`🔧 Bootstrap fixed ${fixed} old product field(s)`);
}

module.exports = { bootstrapData, DEFAULT_CATEGORIES };
