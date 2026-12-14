// Adds MongoDB $jsonSchema validators, so the database itself rejects bad documents
// (a second line of defence after the Mongoose schemas).
const number = { bsonType: ["double", "int", "long", "decimal"] };

const VALIDATORS = {
  users: {
    bsonType: "object",
    required: ["name", "email", "password", "role"],
    properties: {
      name: { bsonType: "string", minLength: 1 },
      email: { bsonType: "string", pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$" },
      password: { bsonType: "string", minLength: 20 }, // always a bcrypt hash
      role: { enum: ["admin", "staff", "customer"] },
    },
  },
  products: {
    bsonType: "object",
    required: ["name", "price", "category"],
    properties: {
      name: { bsonType: "string", minLength: 1 },
      price: { ...number, minimum: 0 },
      stock: { ...number, minimum: 0 },
      category: { bsonType: "objectId" },
      sizes: { bsonType: "array", minItems: 1, items: { enum: ["S", "M", "L", "XL"] } },
    },
  },
  orders: {
    bsonType: "object",
    required: ["user", "items", "total", "status"],
    properties: {
      user: { bsonType: "objectId" },
      total: { ...number, minimum: 0 },
      status: { enum: ["pending", "shipped", "delivered", "cancelled"] },
      items: {
        bsonType: "array",
        minItems: 1,
        items: {
          bsonType: "object",
          required: ["product", "name", "price", "size", "quantity"],
          properties: { product: { bsonType: "objectId" }, quantity: { ...number, minimum: 1 } },
        },
      },
    },
  },
};

async function setValidator(db, name, schema) {
  const exists = (await db.listCollections({ name }).toArray()).length > 0;
  const options = { validator: schema ? { $jsonSchema: schema } : {}, validationLevel: schema ? "moderate" : "off" };
  if (exists) await db.command({ collMod: name, ...options });
  else if (schema) await db.createCollection(name, options);
}

module.exports = {
  async up(db) {
    for (const [name, schema] of Object.entries(VALIDATORS)) await setValidator(db, name, schema);
  },
  async down(db) {
    for (const name of Object.keys(VALIDATORS)) await setValidator(db, name, null);
  },
};
