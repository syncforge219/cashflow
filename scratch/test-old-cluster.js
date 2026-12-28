const mongoose = require("mongoose");
const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

async function test() {
  const uri = process.env.MONGODB_URI;
  console.log("Testing password qiLG7nlTIDgKzQ0t on cluster0.jq4axfo.mongodb.net...");
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log(">>> SUCCESS ON cluster0.jq4axfo.mongodb.net <<<");
    await mongoose.disconnect();
  } catch (err) {
    console.error("Failed:", err.message);
  }
}

test();
