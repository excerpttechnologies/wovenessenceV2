import 'dotenv/config';
import mongoose from 'mongoose';
import Grc from '@/models/Grc';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import {
  buildGrcItemSnapshot,
  isGrcOriginUnit,
  purchasedQtyOfUnit,
} from '@/lib/grcPurchasedQty';
import { grcTotals } from '@/lib/grcMoney';

const apply = process.argv.includes('--apply');
const grcIdArg = process.argv.find((a) => a.startsWith('--grcId='))?.split('=')[1] || '';

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

try {
  const filter = grcIdArg
    ? { _id: new mongoose.Types.ObjectId(grcIdArg) }
    : {
      $or: [
        { grcItems: { $exists: false } },
        { grcItems: { $size: 0 } },
      ],
    };

  const grcs = await Grc.find(filter).select('_id grcNumber totalQuantity taxable gst netAmount grcItems').lean();
  let updatedGrcs = 0;
  let updatedLabels = 0;

  for (const grc of grcs) {
    const idStr = String(grc._id);
    const rawRows = await BarcodeLabel.find({ grcId: idStr }).sort({ createdAt: 1, _id: 1 }).lean();
    if (!rawRows.length) continue;

    const origins = rawRows.filter(isGrcOriginUnit);
    const originList = origins.length ? origins : rawRows;
    const grcRowsForTotals = originList.map((u) => {
      const pq = purchasedQtyOfUnit(u, rawRows);
      return { ...u, qty: String(pq), qtyNum: pq, receivedQty: String(pq), receivedQtyNum: pq };
    });
    const snapshotItems = grcRowsForTotals.map((u) => buildGrcItemSnapshot(u, rawRows));
    const totals = grcTotals(grcRowsForTotals);

    const labelsNeedingReceivedQty = originList.filter(
      (u) => !(Number(u.receivedQtyNum) > 0) || !String(u.receivedQty || '').trim()
    );

    if (apply) {
      await Grc.updateOne(
        { _id: grc._id },
        {
          $set: {
            grcItems: snapshotItems,
            ...(grc.totalQuantity === 0 && totals.totalQuantity > 0 ? totals : {}),
          },
        }
      );
      for (const u of labelsNeedingReceivedQty) {
        const pq = purchasedQtyOfUnit(u, rawRows);
        await BarcodeLabel.updateOne(
          { _id: u._id },
          { $set: { receivedQty: String(pq), receivedQtyNum: pq } }
        );
        updatedLabels += 1;
      }
    }
    updatedGrcs += 1;
    if (grcIdArg || updatedGrcs <= 10) {
      console.log(
        `${apply ? '[APPLIED]' : '[DRY-RUN]'} GRC ${grc.grcNumber || idStr}: items=${snapshotItems.length}, totalQty=${totals.totalQuantity}, liveSum=${originList.reduce((s, r) => s + (Number(r.qtyNum ?? r.qty) || 0), 0)}, labelsToUpdate=${labelsNeedingReceivedQty.length}`
      );
    }
  }

  console.log({ apply, scannedGrcs: grcs.length, updatedGrcs, updatedLabels });
} finally {
  await mongoose.disconnect();
}
