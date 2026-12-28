const mongoose = require("mongoose");
const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const srvUri = process.env.MONGODB_URI;

async function test() {
  try {
    const conn = await mongoose.connect(srvUri, { serverSelectionTimeoutMS: 10000 });
    console.log("SRV Connection successful!");
    console.log("Host:", conn.connection.host);
    console.log("Port:", conn.connection.port);
    console.log("Name:", conn.connection.name);
    console.log("Client topology servers:", Array.from(conn.connection.client.topology.s.servers.keys()));
    await mongoose.disconnect();
  } catch (err) {
    console.error("SRV Connection error:", err);
  }
}

test();
