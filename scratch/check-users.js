const mongoose = require("mongoose");
const uri = process.env.MONGODB_URI;

async function checkUsers() {
  await mongoose.connect(uri);
  const users = await mongoose.connection.db.collection("users").find({}).toArray();
  console.log("Found users count:", users.length);
  for (let u of users) {
    console.log("User:", { id: u._id, email: u.email, name: u.name, role: u.role, hasPassword: !!u.password });
  }
  await mongoose.disconnect();
}

checkUsers().catch(console.error);
