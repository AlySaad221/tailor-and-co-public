// Seeds realistic demo data: categories, products, one account per role, a few customers
// and ~60 orders spread over the last 30 days (so the dashboard and the recommender have data).
// Safe to run again: existing data is kept. Use `npm run seed -- --reset` to wipe and start over.
require("dotenv").config();
const mongoose = require("mongoose");
const { productionDemoAccounts } = require("./production-demo-accounts");
const bcrypt = require("bcryptjs");
const Category = require("../models/category.model");
const Product = require("../models/product.model");
const User = require("../models/user.model");
const Order = require("../models/order.model");

const categories = [
  { name: "Men", slug: "men", description: "Menswear" },
  { name: "Women", slug: "women", description: "Womenswear" },
  { name: "Kids", slug: "kids", description: "Clothes for kids" },
];

const products = require("./demo-catalog.json");

// demo accounts, one per role (shown in the README)
const accounts = [
  { name: "Store Admin", email: process.env.ADMIN_EMAIL || "admin@tailorandco.example", password: process.env.ADMIN_PASSWORD || "Admin@123", role: "admin" },
  { name: "Sara Staff", email: "staff@tailorandco.example", password: "Staff@123", role: "staff" },
  { name: "Omar Customer", email: "customer@tailorandco.example", password: "Customer@123", role: "customer", phone: "+20 100 123 4567", address: "12 Tahrir St, Cairo" },
  { name: "Mona Adel", email: "mona@example.com", password: "Customer@123", role: "customer", phone: "+20 111 222 3333", address: "5 Corniche Rd, Alexandria" },
  { name: "Youssef Ali", email: "youssef@example.com", password: "Customer@123", role: "customer", phone: "+20 122 333 4444", address: "33 Abbas El Akkad, Nasr City" },
  { name: "Nour Hassan", email: "nour@example.com", password: "Customer@123", role: "customer", phone: "+20 109 555 6666", address: "8 Road 9, Maadi" },
];

// products that are usually bought together (gives the collaborative recommender a signal)
const BASKETS = [
  ["Classic White T-Shirt", "Baggy Blue Jeans"],
  ["California 1994 Graphic Tee", "Oversized Joggers"],
  ["Grey Washed Graphic Tee", "Grey Wide-Leg Sweatpants"],
  ["Black Tipped Polo", "Baggy Blue Jeans"],
  ["Classic White T-Shirt"],
  ["California 1994 Graphic Tee", "Grey Washed Graphic Tee"],
  ["Oversized Joggers", "Grey Wide-Leg Sweatpants"],
];

// deterministic pseudo-random numbers, so every seed produces the same demo data
let state = 42;
const rand = () => ((state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pickOne = (list) => list[Math.floor(rand() * list.length)];

async function seedOrders(productsByName, customers) {
  if (await Order.exists({})) return console.log("ℹ️  Orders already exist, skipping demo orders");
  const DAY = 24 * 60 * 60 * 1000;
  const orders = [];
  for (let i = 0; i < 60; i += 1) {
    const daysAgo = Math.floor(rand() * 30);
    const createdAt = new Date(Date.now() - daysAgo * DAY - Math.floor(rand() * DAY));
    const customer = pickOne(customers);
    const items = pickOne(BASKETS).map((name) => {
      const p = productsByName.get(name);
      return { product: p._id, name: p.name, price: p.price, imageUrl: p.imageUrl, size: pickOne(p.sizes), quantity: 1 + Math.floor(rand() * 2) };
    });
    // older orders are mostly delivered, recent ones still pending/shipped
    const roll = rand();
    const status = daysAgo > 7 ? (roll < 0.85 ? "delivered" : "cancelled") : roll < 0.5 ? "pending" : roll < 0.9 ? "shipped" : "cancelled";
    orders.push({
      user: customer._id,
      items,
      total: Math.round(items.reduce((s, it) => s + it.price * it.quantity, 0) * 100) / 100,
      shippingAddress: customer.address,
      phone: customer.phone,
      status,
      createdAt,
      updatedAt: createdAt,
    });
  }
  // validate with Mongoose, then insert through the driver so our past createdAt dates are kept
  const docs = orders.map((o) => new Order(o));
  for (const doc of docs) await doc.validate();
  await Order.collection.insertMany(docs.map((d) => ({ ...d.toObject({ depopulate: true }), createdAt: d.get("createdAt"), updatedAt: d.get("createdAt") })));
  console.log(`✅ ${orders.length} demo orders seeded`);
}

(async () => {
  try {
    const production = process.env.NODE_ENV === "production";
    const reset = process.argv.includes("--reset");
    if (production && reset) throw new Error("Refusing to reset a production database");
    const selectedAccounts = production ? productionDemoAccounts(accounts, process.env) : accounts;
    await mongoose.connect(process.env.MONGO_URI);
    if (production && mongoose.connection.name !== "tailor-and-co-demo") {
      throw new Error("Production seeding is restricted to the dedicated tailor-and-co-demo database");
    }
    if (reset) {
      await mongoose.connection.dropDatabase();
      console.log("🧹 Database dropped");
    }
    const indexMethod = production ? "createIndexes" : "syncIndexes";
    await Promise.all([Category, Product, User, Order].map((Model) => Model[indexMethod]()));

    for (const c of categories) {
      await Category.updateOne({ slug: c.slug }, { $setOnInsert: c }, { upsert: true });
    }
    const categoryBySlug = new Map((await Category.find()).map((c) => [c.slug, c._id]));
    console.log(`✅ ${categories.length} categories seeded`);

    for (const { stock, category, ...fields } of products) {
      // Insert missing products only; keep existing catalog edits, inventory and IDs.
      const timestamp = new Date();
      await Product.updateOne(
        { name: fields.name },
        { $setOnInsert: { ...fields, category: categoryBySlug.get(category), stock, createdAt: timestamp, updatedAt: timestamp } },
        { upsert: true, timestamps: false }
      );
    }
    const productsByName = new Map((await Product.find()).map((p) => [p.name, p]));
    console.log(`✅ ${products.length} products seeded`);

    for (const { password, ...account } of selectedAccounts) {
      const email = account.email.toLowerCase();
      if (await User.exists({ email })) continue;
      await User.create({ ...account, email, password: await bcrypt.hash(password, 12) });
      console.log(`✅ ${account.role.padEnd(8)} ${email}`);
    }

    const customers = await User.find({ role: "customer", address: { $exists: true } });
    await seedOrders(productsByName, customers);
  } catch (err) {
    console.error("❌ Seed failed:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
