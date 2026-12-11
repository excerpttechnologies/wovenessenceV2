'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import GCRBarcodeGeneration from '@/components/GCRBarcodeGeneration';

export default function GrcBarcodeGenerationPage() {
  const { id } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const loadVersion = useRef(0);

  // Re-read the grid after Submit while keeping the operator's entry pinned.
  const load = useCallback(async (signal) => {
    if (!id) return;
    const version = ++loadVersion.current;
    try {
      const response = await fetch(`/api/grc/${id}?includeLatestBarcodeEntry=1`, { cache: 'no-store', signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Failed to load GRC');
      if (!signal?.aborted && version === loadVersion.current) {
        setData(result);
        setError(null);
      }
    } catch (loadError) {
      if (!signal?.aborted && version === loadVersion.current) {
        setError({ id, message: loadError.message || 'Failed to load GRC' });
      }
    }
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);
  const loadError = error?.id === id ? error.message : '';
  if (data?.grc?._id !== id || !data) {
    if (loadError) return <div className="p-6 text-sm text-red-600">{loadError}</div>;
    return <div className="p-6 text-sm text-slate-500">Loading GRC and supplier price calculation setup...</div>;
  }

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <button type="button" className="btn" onClick={() => router.push(`/admin/transaction/purchase/grc/${id}`)}>
          Back to GRC
        </button>
        <div className="text-sm font-semibold">Barcode Generation - {data.grc.grcNumber}</div>
      </div>

        {loadError && <p role="alert" className="px-4 py-2 text-sm text-red-600">{loadError}</p>}

        {/* The GRC header is passed as grcHeader for the barcode value every
            barcode of this GRC carries - SUPPLIER_CODE * GRC_NUMBER *
            BILL_SL_NO * SERIAL_NO (lib/barcodeValue.js) - which the grid shows
            before a row is saved. The Bill Sl No. is the row's own, so it is
            not in the header; lastSerialByBill / serialFloorBase /
            lastBarcodeSeq are the serials the GRC has already given, so the
            grid counts on from where the save route will. */}
        <GCRBarcodeGeneration
          key={id}
          grcId={id}
          initialRows={data.rows}
          grcLock={data.grcLock || null}
          latestEntryOnly
          initialLatestEntry={data.latestBarcodeEntry}
          supplierMarkup={data.grc.supplierMarkup}
          supplierPriceSetup={data.grc.supplierPriceSetup || null}
          grcHeader={{
            grcId: id,
            grcNumber: data.grc.grcNumber || '',
            supplierCode: data.grc.supplierCode || '',
            lastBarcodeSeq: Number(data.grc.lastBarcodeSeq) || 0,
            lastSerialByBill: data.grc.lastSerialByBill,
            serialFloorBase: data.grc.serialFloorBase,
          }}
          onSaved={load}
          editMode
        />
    </div>
  );
}
