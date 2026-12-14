// Shared setup for the integration tests. Each test file gets its own database
// (MONGO_URI_TEST + a suffix) that is dropped before and after, so real data is never touched.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const http = require("http");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const app = require("../app");
const { initSocket } = require("../services/socket");
const { registerJobs } = require("../jobs/handlers");
const User = require("../models/user.model");
const Category = require("../models/category.model");

registerJobs();
const BASE_URI = process.env.MONGO_URI_TEST || "mongodb://127.0.0.1:27017/tailor-and-co-test";

async function startTestServer(suffix) {
  await mongoose.connect(`${BASE_URI}-${suffix}`);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  const server = http.createServer(app);
  initSocket(server, ["http://localhost:4200"]);
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://localhost:${server.address().port}`;

  // fetch wrapper: JSON in/out, optional bearer token, optional cookie
  const api = async (method, path, { body, token, cookie } = {}) => {
    const res = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const setCookie = res.headers.get("set-cookie") || "";
    const refreshCookie = /refreshToken=([^;]*)/.exec(setCookie)?.[0];
    return { status: res.status, body: text ? JSON.parse(text) : null, refreshCookie, setCookie };
  };

  const stop = async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  };

  return { base, api, stop, server };
}

// Creates a user directly in the database and logs in through the API.
async function loginAs(api, role, email = `${role}@test.com`) {
  await User.create({ name: role, email, password: await bcrypt.hash("Secret123", 4), role });
  const res = await api("POST", "/auth/login", { body: { email, password: "Secret123" } });
  return { token: res.body.accessToken, user: res.body.user, cookie: res.refreshCookie };
}

async function makeCategories() {
  const men = await Category.create({ name: "Men", slug: "men" });
  const women = await Category.create({ name: "Women", slug: "women" });
  return { men, women };
}

module.exports = { startTestServer, loginAs, makeCategories };
