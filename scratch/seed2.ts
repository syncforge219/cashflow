import mongoose from "mongoose";
import Admission from "../src/models/Admission";
import Payment from "../src/models/Payment";

async function fix() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const adm = await Admission.findOne({ fullName: 'c++' });
  if (adm) {
    const p = new Payment({
      admissionId: adm._id,
      studentName: adm.fullName,
      amountReceived: adm.amountReceivedToday,
      paymentMode: adm.paymentMode,
      referenceNo: adm.transactionNo,
      company: adm.companyAssigned,
      paymentDate: adm.paymentDate || new Date()
    });
    await p.save();
    console.log("Fixed missing payment record for c++");
  }
  process.exit(0);
}

fix().catch(console.error);
