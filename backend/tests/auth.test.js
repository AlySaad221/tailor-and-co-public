// Authentication: bcrypt hashing, JWT access tokens, refresh token rotation in an HTTP-only cookie.
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const User = require("../models/user.model");
const { startTestServer } = require("./helpers");

let ctx;
before(async () => (ctx = await startTestServer("auth")));
after(() => ctx.stop());

const register = (email, password = "Secret123", extra = {}) =>
  ctx.api("POST", "/auth/register", { body: { name: "Alice", email, password, ...extra } });

describe("register", () => {
  test("creates a customer (role in the body is ignored), hashes the password, sets an HTTP-only cookie", async () => {
    const res = await register("alice@test.com", "Secret123", { role: "admin" });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, "customer");
    assert.equal(res.body.user.password, undefined);
    assert.ok(res.body.accessToken);
    assert.match(res.setCookie, /HttpOnly/i);
    const stored = await User.findOne({ email: "alice@test.com" });
    assert.match(stored.password, /^\$2[aby]\$12\$/); // bcrypt, 12 rounds, salted
  });

  test("rejects weak passwords, bad emails and duplicates", async () => {
    assert.equal((await register("weak@test.com", "short")).status, 400);
    assert.equal((await register("weak@test.com", "onlyletters")).status, 400);
    assert.equal((await register("not-an-email")).status, 400);
    assert.equal((await register("ALICE@test.com")).status, 409);
  });
});

describe("login", () => {
  test("valid credentials return a token; wrong password is 401", async () => {
    const ok = await ctx.api("POST", "/auth/login", { body: { email: "alice@test.com", password: "Secret123" } });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.accessToken);
    const bad = await ctx.api("POST", "/auth/login", { body: { email: "alice@test.com", password: "Wrong1234" } });
    assert.equal(bad.status, 401);
  });

  test("operator objects are stripped (NoSQL injection) and give 400", async () => {
    const res = await ctx.api("POST", "/auth/login", { body: { email: { $gt: "" }, password: { $gt: "" } } });
    assert.equal(res.status, 400);
  });

  test("/auth/me needs a valid token", async () => {
    assert.equal((await ctx.api("GET", "/auth/me")).status, 401);
    assert.equal((await ctx.api("GET", "/auth/me", { token: "garbage" })).status, 401);
    const login = await ctx.api("POST", "/auth/login", { body: { email: "alice@test.com", password: "Secret123" } });
    const me = await ctx.api("GET", "/auth/me", { token: login.body.accessToken });
    assert.equal(me.body.email, "alice@test.com");
  });
});

describe("refresh token rotation", () => {
  test("refresh returns a new access token and a new cookie; the old cookie stops working", async () => {
    const login = await ctx.api("POST", "/auth/login", { body: { email: "alice@test.com", password: "Secret123" } });
    const first = login.refreshCookie;

    const refreshed = await ctx.api("POST", "/auth/refresh", { cookie: first });
    assert.equal(refreshed.status, 200);
    assert.ok(refreshed.body.accessToken);
    assert.notEqual(refreshed.refreshCookie, first);

    // reusing the old token is treated as theft: 401 and the whole family is revoked
    assert.equal((await ctx.api("POST", "/auth/refresh", { cookie: first })).status, 401);
    assert.equal((await ctx.api("POST", "/auth/refresh", { cookie: refreshed.refreshCookie })).status, 401);
  });

  test("logout revokes the refresh token", async () => {
    const login = await ctx.api("POST", "/auth/login", { body: { email: "alice@test.com", password: "Secret123" } });
    assert.equal((await ctx.api("POST", "/auth/logout", { cookie: login.refreshCookie })).status, 204);
    assert.equal((await ctx.api("POST", "/auth/refresh", { cookie: login.refreshCookie })).status, 401);
  });

  test("refresh without a cookie is 401", async () => {
    assert.equal((await ctx.api("POST", "/auth/refresh")).status, 401);
  });
});
