"use strict";
const { randomBytes } = require("node:crypto");

const variables = ["DEMO_ADMIN_PASSWORD", "DEMO_STAFF_PASSWORD", "DEMO_CUSTOMER_PASSWORD"];

function productionDemoAccounts(accounts, env) {
  const passwords = variables.map((key) => env[key]);
  if (passwords.some((value) => !value || Buffer.byteLength(value) < 20 || Buffer.byteLength(value) > 72) ||
      new Set(passwords).size !== passwords.length) {
    throw new Error("Set three distinct demo role passwords (20–72 bytes) before production seeding");
  }
  const used = new Set(passwords);
  return accounts.map((account, i) => {
    let password = passwords[i];
    if (!password) {
      do { password = randomBytes(32).toString("base64url"); } while (used.has(password));
      used.add(password);
    }
    return { ...account, password };
  });
}

module.exports = { productionDemoAccounts };
