const mongoose = require("mongoose");
const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const srvUri = process.env.MONGODB_URI;

async function test() {
  try {
    console.log("Testing connection to cluster0.jq4axfo.mongodb.net...");
    await mongoose.connect(srvUri, { serverSelectionTimeoutMS: 5000 });
    console.log("SUCCESSFULLY CONNECTED TO MONGODB!");
    await mongoose.disconnect();
  } catch (err) {
    console.error("Connection failed:", err.message);
  }
}

test();
