// Prints the recommender's view of the catalogue: handy for the demo and the report.
// Usage: npm run recs-demo
require("dotenv").config();
const mongoose = require("mongoose");
const { loadModel } = require("../ml/model-store");
const { similarTo, modelInfo } = require("../ml/recommender");

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    const model = await loadModel();
    console.log("Model:", modelInfo(model), "\n");
    for (const [id, product] of model.products) {
      console.log(`${product.name}`);
      for (const r of similarTo(model, id, 3)) {
        console.log(`   -> ${r.product.name.padEnd(30)} score ${r.score.toFixed(3)}  ${r.reason.padEnd(15)} shared: ${r.matchedTerms.join(", ")}`);
      }
    }
  } catch (err) {
    console.error("Failed:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
