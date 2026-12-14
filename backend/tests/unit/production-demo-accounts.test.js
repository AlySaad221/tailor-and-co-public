"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { productionDemoAccounts } = require("../../scripts/production-demo-accounts");
const copies = ["admin", "staff", "customer", "customer"].map((role) => ({ role, password: "local-only" }));
const env = { DEMO_ADMIN_PASSWORD: "a".repeat(32), DEMO_STAFF_PASSWORD: "b".repeat(32), DEMO_CUSTOMER_PASSWORD: "c".repeat(32) };
test("requires distinct non-default passwords for the production demo roles", () => {
  assert.throws(() => productionDemoAccounts(copies, {}), /distinct demo role passwords/);
  assert.throws(() => productionDemoAccounts(copies, { ...env, DEMO_STAFF_PASSWORD: env.DEMO_ADMIN_PASSWORD }), /distinct demo role passwords/);
  const accounts = productionDemoAccounts(copies, env);
  assert.deepEqual(accounts.slice(0, 3).map((a) => a.password), Object.values(env));
  assert.equal(accounts[3].role, "customer");
  assert.notEqual(accounts[3].password, "local-only");
  assert.equal(copies[0].password, "local-only");
});
