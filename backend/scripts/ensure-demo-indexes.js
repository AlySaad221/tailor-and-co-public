"use strict";
const mongoose = require("mongoose");
const fs = require("node:fs");
const path = require("node:path");

(async () => {
  const directory = path.join(__dirname, "..", "models");
  for (const name of fs.readdirSync(directory).filter((x) => x.endsWith(".model.js"))) {
    require(path.join(directory, name));
  }
  try {
    await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, serverSelectionTimeoutMS: 12000 });
    for (const name of mongoose.modelNames()) await mongoose.model(name).createIndexes();
  } finally {
    await mongoose.disconnect();
  }
})().catch((err) => {
  console.error("Index setup failed:", err.name, err.code ?? "");
  process.exitCode = 1;
});
