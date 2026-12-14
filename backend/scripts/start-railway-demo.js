"use strict";

const { spawn } = require("node:child_process");
const { MongoClient } = require("mongoose").mongo;

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(command + " exited " + code)));
  });
}

async function initialize() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error("MONGO_URI is required");
  const url = new URL(uri);
  if (process.env.NODE_ENV !== "production" || url.protocol !== "mongodb:" ||
      url.hostname !== "mongodb.railway.internal" || url.pathname !== "/tailor-and-co-demo") {
    throw new Error("Demo initializer may only run against the dedicated private Railway demo database");
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 12000 });
  const parameter = "indexBuildMinAvailableDiskSpaceMB";
  let original;
  let changed = false;
  try {
    await client.connect();
    const admin = client.db("admin");
    const db = client.db("tailor-and-co-demo");
    const state = db.collection("deployment_state");
    original = (await admin.command({ getParameter: 1, [parameter]: 1 }))[parameter];
    const stats = await db.command({ dbStats: 1 });
    const availableMB = (stats.fsTotalSize - stats.fsUsedSize) / 1048576;
    // Railway's free volume is smaller than the default 500 MB index-build
    // reserve. Keep 128 MB reserved, for this initializer only.
    if (Number.isFinite(availableMB) && availableMB < original && availableMB >= 128) {
      await admin.command({ setParameter: 1, [parameter]: 128 });
      changed = true;
    }
    await run("npm", ["run", "migrate"]);
    if (!(await state.findOne({ _id: "demo-seed-v1" }))) {
      await run("npm", ["run", "seed"]);
      // Create the remaining application indexes while the temporary reserve applies.
      await run(process.execPath, ["scripts/ensure-demo-indexes.js"]);
      await state.updateOne({ _id: "demo-seed-v1" }, { $setOnInsert: { seededAt: new Date() } }, { upsert: true });
    }
  } finally {
    try {
      if (changed) await client.db("admin").command({ setParameter: 1, [parameter]: original });
    } finally {
      await client.close();
    }
  }
}

initialize().then(() => {
  const server = spawn(process.execPath, ["server.js"], { stdio: "inherit" });
  process.once("SIGTERM", () => server.kill("SIGTERM"));
  process.once("SIGINT", () => server.kill("SIGINT"));
  server.once("error", () => { process.exitCode = 1; });
  server.once("exit", (code) => { process.exitCode = code ?? 1; });
}).catch((err) => {
  console.error("Demo initialization failed:", err.name, err.code ?? "", err.message.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/g, "[redacted URI]"));
  process.exitCode = 1;
});
