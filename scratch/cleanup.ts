import mongoose from "mongoose";

async function cleanup() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection;
  const dummyNames = ['John Doe', 'Priya Sharma', 'Aman Gupta'];
  
  await db.collection('admissions').deleteMany({ fullName: { $in: dummyNames } });
  await db.collection('payments').deleteMany({ studentName: { $in: dummyNames } });
  
  console.log('Deleted dummy records successfully.');
  process.exit(0);
}

cleanup().catch(console.error);
