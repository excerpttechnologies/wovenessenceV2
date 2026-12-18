import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { assertDocumentLocationAccess } from '@/lib/locationAccess';
import { screenDenialAny, SCREENS, ACTIONS } from '@/lib/screenPermission';
import dbConnect from '@/lib/db';
import Grc from '@/models/Grc';
import BarcodeLabel from '@/lib/barcodeLabel';
import { generateBatchZpl90x68, generateTestPrn, DEFAULT_ZPL_CONFIG } from '@/lib/zpl90x68';

export async function GET(req, { params }) {
  const session = await requireSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const permission = { session, screens: [SCREENS.PRINT_LABEL, SCREENS.GRC], action: ACTIONS.READ };

  if (id === 'test') {
    if (await screenDenialAny(permission)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const { searchParams } = new URL(req.url);
    const count = Math.max(1, Number(searchParams.get('count')) || 1);
    const prn = generateTestPrn(count);
    return new NextResponse(prn, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="test_${count}_labels_90x68.prn"`,
      },
    });
  }

  try {
    await dbConnect();
    const grc = await Grc.findById(id).lean();
    if (!grc) {
      return NextResponse.json({ error: 'GRC not found' }, { status: 404 });
    }

    const locationDenied = await assertDocumentLocationAccess(session, grc);
    if (locationDenied) return locationDenied;
    if (await screenDenialAny({ ...permission, businessId: grc.businessId })) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rows = await BarcodeLabel.find({ grcId: id }).lean();
    const printableRows = rows.filter((r) => r.barcodeNo || r.barcodeGenerated);

    if (!printableRows.length) {
      return NextResponse.json({ error: 'No barcode labels found for this GRC' }, { status: 400 });
    }

    const prn = generateBatchZpl90x68(printableRows, DEFAULT_ZPL_CONFIG);

    return new NextResponse(prn, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Content-Disposition': `attachment; filename="grc_${grc.grcNumber || id}_90x68.prn"`,
      },
    });
  } catch (err) {
    console.error('Error generating ZPL for GRC:', err);
    return NextResponse.json({ error: err.message || 'Failed to generate ZPL' }, { status: 500 });
  }
}
