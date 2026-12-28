const mongoose = require("mongoose");

const uri = process.env.MONGODB_URI;

async function test() {
  console.log("Testing DIRECT connection string without custom DNS...");
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log("DIRECT CONNECTION SUCCESSFUL!");
    await mongoose.disconnect();
  } catch (err) {
    console.error("DIRECT CONNECTION FAILED:", err);
  }
}

test();
