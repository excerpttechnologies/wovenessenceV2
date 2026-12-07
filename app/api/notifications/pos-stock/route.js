// import { isValidObjectId } from 'mongoose';
// import dbConnect from '@/lib/db';
// import { requireSession } from '@/lib/session';
// import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
// import PosStockAlert from '@/models/PosStockAlert';
// import { isPosAlertAdmin, unreadPosAlertFilter } from '@/lib/posStockAlerts';

// /* ==========================================================================
//    /api/notifications/pos-stock

//    POST   the POS till reports a Cashier's Stock − / + presses on a line.
//           Only recorded when the logged-in user's role is Cashier - the role
//           is read from the session, never trusted from the request.
//    PATCH  an Admin / Super Admin marks alerts read for themselves:
//           { ids: [...] } or { all: true } (every unread alert they can see).
//    ========================================================================== */

// const json = (d, s = 200) => Response.json(d, { status: s });
// const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
// const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);

// export async function POST(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   /* only cashiers raise these alerts; anyone else is a silent no-op */
//   if (session.role !== 'Cashier') return json({ ok: true, skipped: true });

//   const body = await req.json().catch(() => ({}));
//   await dbConnect();

//   const authScope = await resolveAuthorizedScope(session, {
//     businessId: body.business, locationId: body.location,
//   });
//   if (!authScope.ok) return scopeErrorResponse(authScope);
//   const businessId = authScope.businessId || '';
//   if (!businessId || !isValidObjectId(businessId)) return json({ error: 'Business is required' }, 400);
//   const locationId = authScope.locationId && isValidObjectId(authScope.locationId) ? authScope.locationId : null;

//   const change = num(body.change);
//   if (!change) return json({ ok: true, skipped: true });

//   const alert = await PosStockAlert.create({
//     businessId,
//     locationId,
//     finYear: str(body.finYear, 20),
//     userId: session.id && isValidObjectId(String(session.id)) ? session.id : null,
//     userName: str(session.name, 120),
//     role: session.role,
//     barcode: str(body.barcode, 80),
//     itemCode: str(body.itemCode, 120),
//     description: str(body.description),
//     unit: str(body.unit, 20),
//     qtyBefore: num(body.qtyBefore),
//     qtyAfter: num(body.qtyAfter),
//     change,
//     presses: Math.max(1, Math.trunc(num(body.presses)) || 1),
//   });
//   return json({ ok: true, id: String(alert._id) });
// }

// export async function PATCH(req) {
//   const session = await requireSession();
//   if (!session) return json({ error: 'Unauthorized' }, 401);
//   if (!isPosAlertAdmin(session)) return json({ error: 'Forbidden' }, 403);

//   const body = await req.json().catch(() => ({}));
//   await dbConnect();

//   const filter = await unreadPosAlertFilter(session);
//   if (!filter) return json({ ok: true, updated: 0 });

//   if (!body.all) {
//     const ids = (Array.isArray(body.ids) ? body.ids : []).filter((id) => isValidObjectId(String(id)));
//     if (!ids.length) return json({ ok: true, updated: 0 });
//     filter._id = { $in: ids };
//   }

//   const r = await PosStockAlert.updateMany(filter, { $addToSet: { readBy: session.id } });
//   return json({ ok: true, updated: r.modifiedCount || 0 });
// }




import { isValidObjectId } from 'mongoose';
import dbConnect from '@/lib/db';
import { requireSession } from '@/lib/session';
import { resolveAuthorizedScope, scopeErrorResponse } from '@/lib/locationAccess';
import PosStockAlert from '@/models/PosStockAlert';
import { isPosAlertAdmin, unreadPosAlertFilter } from '@/lib/posStockAlerts';

/* ==========================================================================
   /api/notifications/pos-stock

   POST   the POS till reports a Cashier's Stock − / + presses on a line.
          Only recorded when the logged-in user's role is Cashier - the role
          is read from the session, never trusted from the request.
   PATCH  an Admin / Super Admin marks alerts read for themselves:
          { ids: [...] } or { all: true } (every unread alert they can see).
   ========================================================================== */

const json = (d, s = 200) => Response.json(d, { status: s });
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);

export async function POST(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  /* only cashiers raise these alerts; anyone else is a silent no-op */
  if (session.role !== 'Cashier') return json({ ok: true, skipped: true });

  const body = await req.json().catch(() => ({}));
  await dbConnect();

  const authScope = await resolveAuthorizedScope(session, {
    businessId: body.business, locationId: body.location,
  });
  if (!authScope.ok) return scopeErrorResponse(authScope);
  const businessId = authScope.businessId || '';
  if (!businessId || !isValidObjectId(businessId)) return json({ error: 'Business is required' }, 400);
  const locationId = authScope.locationId && isValidObjectId(authScope.locationId) ? authScope.locationId : null;

  const change = num(body.change);
  if (!change) return json({ ok: true, skipped: true });

  /* ONE NOTIFICATION PER CASHIER + ITEM (user, 07-12-2026). While no admin
     has read it yet, further presses by the same cashier on the same barcode
     on the same day are folded into the SAME alert: the first "qty before"
     is kept, "qty after" moves to the latest, presses and the +/- totals add
     up. Once any admin marks it read, the next press starts a fresh alert. */
  const userId = session.id && isValidObjectId(String(session.id)) ? session.id : null;
  const barcode = str(body.barcode, 80);
  const presses = Math.max(1, Math.trunc(num(body.presses)) || 1);
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);

  const alert = await PosStockAlert.findOneAndUpdate(
    {
      businessId,
      locationId,
      userId,
      barcode,
      readBy: { $size: 0 },
      createdAt: { $gte: dayStart },
    },
    {
      $setOnInsert: {
        finYear: str(body.finYear, 20),
        role: session.role,
        qtyBefore: num(body.qtyBefore),
        readBy: [],
      },
      $set: {
        userName: str(session.name, 120),
        itemCode: str(body.itemCode, 120),
        description: str(body.description),
        unit: str(body.unit, 20),
        qtyAfter: num(body.qtyAfter),
      },
      $inc: {
        change,
        presses,
        plusQty: change > 0 ? change : 0,
        minusQty: change < 0 ? -change : 0,
      },
    },
    { upsert: true, new: true, sort: { createdAt: -1 } }
  );
  return json({ ok: true, id: String(alert._id) });
}

export async function PATCH(req) {
  const session = await requireSession();
  if (!session) return json({ error: 'Unauthorized' }, 401);
  if (!isPosAlertAdmin(session)) return json({ error: 'Forbidden' }, 403);

  const body = await req.json().catch(() => ({}));
  await dbConnect();

  const filter = await unreadPosAlertFilter(session);
  if (!filter) return json({ ok: true, updated: 0 });

  if (!body.all) {
    const ids = (Array.isArray(body.ids) ? body.ids : []).filter((id) => isValidObjectId(String(id)));
    if (!ids.length) return json({ ok: true, updated: 0 });
    filter._id = { $in: ids };
  }

  const r = await PosStockAlert.updateMany(filter, { $addToSet: { readBy: session.id } });
  return json({ ok: true, updated: r.modifiedCount || 0 });
}
