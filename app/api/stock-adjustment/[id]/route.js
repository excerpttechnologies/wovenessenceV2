import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { screenDenial, SCREENS, ACTIONS as PERM } from '@/lib/screenPermission';
import StockAdjustment from '@/models/StockAdjustment';
import { BarcodeLabel } from '@/lib/barcodeLabel';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { barcodeImageOf } from '@/lib/stockCorrectionApply';
import { APPROVAL_STATUS, CORRECTION_STATUS, normalizeCorrectionStatus } from '@/lib/stockCorrection';

const STOCK_CORRECTION = { screen: SCREENS.STOCK_ADJUSTMENT, label: 'stock corrections' };
const json = (d, s = 200) => Response.json(d, { status: s, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  if (!isValidObjectId(id)) return json({ doc: null }, 404);
  await dbConnect();

  const doc = await StockAdjustment.findById(id).lean();
  if (!doc) return json({ doc: null }, 404);

  const locDenied = await assertDocumentLocationAccess(session, doc);
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...STOCK_CORRECTION, action: PERM.READ, businessId: doc.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const items = Array.isArray(doc.items) ? doc.items : [];
  const needImg = items.map((i) => String(i?.barcodeNo || '').trim()).filter(Boolean);
  const imgMap = new Map();
  if (needImg.length) {
    const labels = await BarcodeLabel.find({ barcodeNo: { $in: needImg } })
      .select('barcodeNo imageUrl image').lean();
    for (const l of labels) {
      const url = barcodeImageOf(l);
      if (url && !imgMap.has(String(l.barcodeNo))) imgMap.set(String(l.barcodeNo), url);
    }
  }

  return json({
    doc: {
      ...doc,
      _id: String(doc._id),
      status: normalizeCorrectionStatus(doc),
      approvalStatus: doc.approvalStatus || APPROVAL_STATUS.NOT_REQUIRED,
      items: items.map((it) => {
        const barcodeNo = String(it?.barcodeNo || it?.barcode || it?.['Barcode No'] || '').trim();
        return { ...it, barcodeNo, imageUrl: String(it?.imageUrl || it?.image || '').trim() || imgMap.get(barcodeNo) || '' };
      }),
    },
  });
}

export async function PUT(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const current = isValidObjectId(id) ? await StockAdjustment.findById(id).lean() : null;
  if (!current) return json({ error: 'Not found' }, 404);

  const locDenied = await assertDocumentLocationAccess(session, current);
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...STOCK_CORRECTION, action: PERM.UPDATE, businessId: current.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const st = normalizeCorrectionStatus(current);
  if (st === CORRECTION_STATUS.COMPLETED || st === CORRECTION_STATUS.REJECTED) {
    return json({ error: `${st} stock corrections cannot be edited. Create a new Stock Correction instead.` }, 409);
  }

  return json({ error: 'Pending corrections must be Accepted or Rejected rather than edited directly.' }, 409);
}

export async function DELETE(req, { params }) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);

  const { id } = await params;
  await dbConnect();

  const existing = isValidObjectId(id) ? await StockAdjustment.findById(id).lean() : null;
  if (!existing) return json({ ok: true });

  const locDenied = await assertDocumentLocationAccess(session, existing);
  if (locDenied) return locDenied;

  const denied = await screenDenial({
    session, ...STOCK_CORRECTION, action: PERM.DELETE, businessId: existing.businessId,
  });
  if (denied) return json({ error: denied.message, code: denied.code }, 403);

  const st = normalizeCorrectionStatus(existing);
  if (st === CORRECTION_STATUS.COMPLETED) {
    return json({ error: 'Completed stock corrections cannot be deleted to preserve the inventory audit trail.' }, 409);
  }

  await StockAdjustment.findByIdAndDelete(id);
  return json({ ok: true });
}
