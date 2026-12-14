// Unit tests (no database): sanitizer, RBAC middleware, pagination params, error handler.
process.env.JWT_SECRET = "unit-secret";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { clean } = require("../../middleware/security.middleware");
const { protect, authorize } = require("../../middleware/auth.middleware");
const { pageParams } = require("../../utils/paginate");
const { errorHandler } = require("../../middleware/error.middleware");
const ApiError = require("../../utils/ApiError");

const fakeRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (c) => ((res.statusCode = c), res);
  res.json = (b) => ((res.body = b), res);
  return res;
};

test("clean() strips HTML and Mongo operators but keeps passwords as typed", () => {
  const out = clean({ name: "<b>Bob</b><script>x()</script>", email: { $gt: "" }, "a.b": 1, password: "P<ss>1word", list: ["<i>x</i>"] });
  assert.deepEqual(out, { name: "Bob", email: {}, password: "P<ss>1word", list: ["x"] });
});

test("protect() accepts a valid token and rejects missing / expired ones", () => {
  let called = false;
  const ok = { headers: { authorization: `Bearer ${jwt.sign({ id: "1", role: "staff" }, "unit-secret")}` } };
  protect(ok, fakeRes(), () => (called = true));
  assert.ok(called);
  assert.equal(ok.user.role, "staff");

  const res = fakeRes();
  protect({ headers: {} }, res, () => assert.fail());
  assert.equal(res.statusCode, 401);

  const expired = fakeRes();
  protect({ headers: { authorization: `Bearer ${jwt.sign({ id: "1", exp: 1 }, "unit-secret")}` } }, expired, () => assert.fail());
  assert.equal(expired.body.error, "Token expired");
});

test("authorize() lets listed roles through and returns 403 for the rest", () => {
  let passed = 0;
  authorize("admin", "staff")({ user: { role: "staff" } }, fakeRes(), () => passed++);
  assert.equal(passed, 1);
  const res = fakeRes();
  authorize("admin")({ user: { role: "customer" } }, res, () => assert.fail());
  assert.equal(res.statusCode, 403);
});

test("pageParams() has safe defaults and caps the limit", () => {
  assert.deepEqual(pageParams({}), { page: 1, limit: 12, skip: 0 });
  assert.deepEqual(pageParams({ page: "3", limit: "1000" }), { page: 3, limit: 50, skip: 100 });
  assert.deepEqual(pageParams({ page: "-4", limit: "abc" }, 5), { page: 1, limit: 5, skip: 0 });
});

test("errorHandler() maps errors to the right status codes and hides 500 details", () => {
  const run = (err) => {
    const res = fakeRes();
    const log = console.error;
    console.error = () => {};
    errorHandler(err, {}, res, () => {});
    console.error = log;
    return res;
  };
  assert.equal(run(new ApiError(404, "nope")).statusCode, 404);
  assert.equal(run(new mongoose.Error.CastError("ObjectId", "x", "_id")).statusCode, 400);
  assert.equal(run(Object.assign(new Error("dup"), { code: 11000, keyValue: { email: "a" } })).statusCode, 409);
  const crash = run(new Error("secret stack detail"));
  assert.equal(crash.statusCode, 500);
  assert.equal(crash.body.error, "Internal server error");
});
