// 'use client';
// import { use } from 'react';
// import TransactionFormView from '@/components/TransactionFormView';
// import { FORM } from '../form';

// /* Edit Goods Receiptc Challans */

// export default function EditTransactionPurchaseGrcPage({ params }) {
//   const { id } = use(params);

//   return (
//     <TransactionFormView
//       id={id}
//       cfg={{
//         title: "Goods Receiptc Challans",
//         addTitle: "Edit Goods Receiptc Challans",
//         basePath: '/admin/',
//         slugPath: "transaction/purchase/grc",
//         endpoint: '/api/purchase-grc',
//         scope: ["business","location","finYear"],
//         docType: "Goods Receipt Challan",
//         form: FORM,
//       }}
//     />
//   );
// }




//sagara

'use client';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Field from '@/components/Field';
import Icon from '@/components/Icon';
import { FORM } from '../form';
import { useScope } from '@/components/ScopeContext';
import { encodedBarcodeValue } from '@/lib/barcodeValue';
import { grcTotals, grcMoney, rowQty, rowTaxable, rowGst, rowNet } from '@/lib/grcMoney';

const fields = FORM.cards.flatMap((card) => card.fields || []);
const number = (value) => Number(value) || 0;

/* The Item With Barcode table's "Barcode Generated" column is hidden from the
   UI, not removed (user, 2026-09-17) - set this to true to show it again.
   barcodeGenerated itself is untouched: labels and printing still use it. */
const SHOW_BARCODE_GENERATED = false;

export default function EditTransactionPurchaseGrcPage() {
  const { id } = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const scope = useScope();
  const [data, setData] = useState({});
  const [supplierOption, setSupplierOption] = useState(null);
  const [rows, setRows] = useState([]);
  const [tab, setTab] = useState(searchParams.get('tab') === 'summary' ? 'summary' : 'items');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [invoiceId, setInvoiceId] = useState(null);
  const [invoiceStatus, setInvoiceStatus] = useState('');
  const [grcLock, setGrcLock] = useState(null);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/grc/${id}`)
      .then((response) => response.json())
      .then((result) => {
        if (result.error) throw new Error(result.error);
        const next = { ...result.grc };
        fields.forEach((field) => {
          const value = result.grc[field.k];
          next[field.k] = value == null ? '' : field.type === 'ref' ? String(value) : value;
        });
        setData(next);
        if (next.supplierId && result.grc.supplierName) {
          setSupplierOption({ value: next.supplierId, label: result.grc.supplierName });
        }
        setRows(result.rows || []);
        setInvoiceId(result.grc.purchaseInvoiceId || null);
        setGrcLock(result.grcLock || null);
      })
      .catch((error) => setStatus(error.message || 'Failed to load GRC'));
  }, [id]);

  /* Every line, and the total under them, through lib/grcMoney.js - the same
     arithmetic the save route stores the header with and the list shows, in
     the same order: line net, line GST, then the taxable value read back out
     of the net. Recomputed whenever `rows` change, so an edited quantity,
     rate, discount or GST rate moves all three together and none of them can
     be left holding the value before the change. */
  const summaryRows = useMemo(() => rows.map((row) => ({
    ...row,
    qty: rowQty(row),
    beforeGst: rowTaxable(row),
    gstAmount: rowGst(row),
    netAmount: rowNet(row),
  })), [rows]);

  const summary = useMemo(() => {
    const totals = grcTotals(rows);
    return { quantity: totals.totalQuantity, taxable: totals.taxable, gst: totals.gst, net: totals.netAmount };
  }, [rows]);

  /* The header's own figures, for a GRC whose rows carry no price - resolved
     the way the list resolves them, so TAXABLE + GST = NET AMOUNT here too
     and an old header's sum of GST percentages is never read as an amount. */
  const headerMoney = useMemo(() => grcMoney(data, rows), [data, rows]);

  async function submit() {
    setSaving(true);
    setStatus('');
    try {
      const response = await fetch(`/api/grc/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, business: scope.business, location: scope.location, finYear: scope.finYear }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Update failed');
      router.push('/admin/transaction/purchase/grc');
    } catch (error) {
      setStatus(error.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  const openBarcode = () => router.push(`/admin/transaction/purchase/grc/${id}/barcode-generation`);
  const set = (key, value) => setData((current) => ({ ...current, [key]: value }));
  const cell = (value) => value || '-';
  /* A GRC with barcode rows is totalled from its rows - taxable = final rate
     x qty, GST = taxable x GST% / 100 - the same figures the Item Summary tab
     and Generate Purchase Invoice use. The stored header totals are read only
     for a GRC with no rows (an imported one, see below): the header the
     barcode save wrote used to hold a selling-price sum and a sum of GST
     percentages, so reading it first showed the wrong Taxable and GST. */
  /* rows count only when at least one carries a purchase price - a GRC whose
     rows have no price yet keeps showing its header */
  const hasRows = summaryRows.some((row) => row.beforeGst > 0);
  const totalTaxable = hasRows ? summary.taxable : headerMoney.taxable;
  /* GST falls back to the header the same way Taxable Value above it does.
     It used to read summary.gst alone, which is derived from the barcode
     rows - and the historical import carried header totals for every GRC but
     barcode rows for only a few. On an imported GRC with no rows the tax line
     therefore showed 0.00 while Taxable Value showed the real figure, and Net
     Purchases Value came out short by exactly the GST (GRC 05061: 20052.33
     instead of the 21055 the document records). Reading both halves from the
     same place is what keeps the block adding up. Nothing is invented - the
     header value is what the source document was imported with, and `gst` is
     not a form field, so Update never writes over it. */
  const totalGst = hasRows ? summary.gst : headerMoney.gst;
  /* the rows' own GST rate for the CGST + SGST line (half each), shown when
     they all share one */
  const gstRates = [...new Set(rows.map((row) => number(row.gst)).filter((rate) => rate > 0))];
  const gstSplit = gstRates.length === 1 ? ` (${(gstRates[0] / 2).toFixed(2)} + ${(gstRates[0] / 2).toFixed(2)}) %` : '';
  const freightBeforeGst = Number(data.freightAmount) || 0;
  const discountAmount = (totalTaxable * (Number(data.discountPercent) || 0)) / 100;
  const roundOffDiscount = Number(data.roundOffDiscount) || 0;
  const roundOff = Number(data.roundOff) || 0;
  const netPurchasesValue = totalTaxable - discountAmount - roundOffDiscount
    + totalGst + freightBeforeGst + roundOff;

  async function generatePurchaseInvoice() {
    setInvoiceStatus('Generating...');
    try {
      const response = await fetch(`/api/purchase-grc/${id}`, { method: 'POST' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setInvoiceStatus(result.error || 'Could not generate invoice'); return; }
      setInvoiceId(result.id);
      setData((current) => ({ ...current, purchaseInvoiceId: result.id }));
      setGrcLock((prev) => ({
        ...(prev || {}),
        locked: true,
        hasPurchaseInvoice: true,
        purchaseInvoiceNo: result.purchaseInvoiceNo || prev?.purchaseInvoiceNo || '',
        reasons: [...new Set([...(prev?.reasons || []), 'PURCHASE_INVOICE'])],
        message: prev?.message || `This GRC entry is locked because Purchase Invoice ${result.purchaseInvoiceNo || result.id} has been generated.`,
      }));
      setInvoiceStatus(result.existing ? 'Purchase Invoice already generated' : 'Purchase Invoice generated');
    } catch {
      setInvoiceStatus('Could not generate invoice');
    }
  }

  /* Partial lock (12-2026): stock that already sold/transferred/moved is
     protected at the barcode row level (barcode-generation screen), not
     on the header form. A cancelled GRC is a finalized financial document
     and stays fully locked. Purchase Invoice no longer locks the entire
     page - GRC information remains editable subject to existing validations. */
  const HARD_LOCK_REASONS = new Set(['CANCELLED']);
  const lockReasons = grcLock?.reasons || [];
  const isHardLocked = Boolean(grcLock?.locked) && lockReasons.some((reason) => HARD_LOCK_REASONS.has(reason));
  const isPartiallyLocked = Boolean(grcLock?.locked) && !isHardLocked;
  const isLocked = isHardLocked;
  const hasPurchaseInvoice = Boolean(grcLock?.hasPurchaseInvoice);

  const partialLockMessage = (() => {
    if (!isPartiallyLocked) return '';
    const used = [];
    if (grcLock.hasSales) used.push(grcLock.soldQty > 0 ? `${grcLock.soldQty} QTY sold` : 'sold stock');
    if (grcLock.hasTransfers) used.push('stock transferred');
    else if (grcLock.hasMovedUnits && !grcLock.hasSales) used.push('stock moved/split/returned');
    const what = used.length ? used.join(' and ') : 'some stock';
    return `PARTIAL EDIT RESTRICTION: ${what} from this GRC has already been used. Stock-affecting fields for that quantity are protected. Other GRC information remains editable. Generate Purchase Invoice is still available.`;
  })();

  if (!data.grcNumber && !status) return <div className="p-6 text-sm text-slate-500">Loading...</div>;

  return (
    <div className="mx-auto max-w-full p-4 text-slate-800">
      <div className="card">
        <div className="card-head flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="card-title">Edit Goods Receipt Challan</span>
            {isLocked && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                Locked
              </span>
            )}
            {isPartiallyLocked && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                Partial
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={openBarcode} className="btn btn-primary">
              {isLocked ? 'View Barcodes' : 'Edit Barcode'}
            </button>
            {/* Close (21-10-2026): back to the GRC list without saving */}
            <button
              type="button"
              className="btn border-danger bg-danger text-white hover:border-[#9f1d17] hover:bg-[#9f1d17]"
              title="Close"
              aria-label="Close"
              onClick={() => router.push('/admin/transaction/purchase/grc')}
            >
              <Icon name="x" size={16} />
            </button>
          </div>
        </div>
        <div className="card-body">
          {hasPurchaseInvoice && (
            <div className="mb-3 rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
              <strong>Information:</strong> Purchase Invoice {grcLock?.purchaseInvoiceNo || grcLock?.message?.match(/Purchase Invoice ([^ ]+)/)?.[1] || String(invoiceId)} has already been generated. You can update GRC information subject to existing transaction validations.
            </div>
          )}
          {isLocked && (
            <div className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <strong>Locked GRC Entry:</strong> This GRC is cancelled and cannot be edited.
            </div>
          )}
          {isPartiallyLocked && (
            <div className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {partialLockMessage}
            </div>
          )}
          {status && <div className="mb-3 text-sm text-slate-600">{status}</div>}
          <fieldset disabled={isLocked} className={isLocked ? 'opacity-80' : ''}>
            <div className="form-grid-4">
              {fields.map((field) => (
                <Field
                  key={field.k}
                  f={isLocked ? { ...field, readOnly: true, disabled: true } : field}
                  value={data[field.k]}
                  data={data}
                  onChange={set}
                  selectedOption={field.k === 'supplierId' ? supplierOption : undefined}
                />
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            className="btn btn-primary mx-auto mt-4 flex w-full max-w-[390px] justify-center disabled:cursor-not-allowed disabled:opacity-50"
            onClick={submit}
            disabled={saving || isLocked}
            title={isLocked ? 'This GRC is cancelled and cannot be edited' : undefined}
          >
            {saving ? 'Saving...' : isLocked ? 'Locked' : 'Update GRC'}
          </button>
        </div>
      </div>

      <div className="card mt-4">
        <div className="card-head flex gap-2">
          {['items', 'summary'].map((key) => (
            <button key={key} type="button" onClick={() => setTab(key)} className={`btn ${tab === key ? 'btn-primary' : ''}`}>
              {key === 'items' ? 'Item With Barcode' : 'Item Summary'}
            </button>
          ))}
        </div>
        <div className="card-body overflow-x-auto">
          {tab === 'items' ? (
            <table className="dt min-w-[1500px]"><thead><tr>{['Item Code', 'Batch/Unique', 'Bill Sl No', 'Supplier Description', 'Qty', 'UOM', 'HSN', 'Pur Rate', 'Final Net', 'GST %', 'Retail Price', 'Offer Price', 'Barcode No', ...(SHOW_BARCODE_GENERATED ? ['Barcode Generated'] : []), ''].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>
              {/* "No barcode items yet" is right for a GRC being built, but
                  misleading for an IMPORTED one - it reads as "none exist",
                  when the truth is the historical export carried no item
                  detail for this GRC. The header knows how much was received,
                  so say that rather than leaving the operator to wonder
                  whether the import dropped something. Nothing is fabricated;
                  the row count is still zero. */}
              {rows.length === 0 && (
                <tr><td colSpan={SHOW_BARCODE_GENERATED ? 15 : 14} className="dt-empty">
                  {data.importedFrom
                    ? `No item detail was included for this GRC in the historical import${data.totalQuantity ? ` - its header records a total quantity of ${data.totalQuantity}` : ''
                    }. Re-import once the source export includes this GRC's items.`
                    : 'No barcode items yet.'}
                </td></tr>
              )}
              {rows.map((row) => <tr key={row._id}><td>{cell(row.itemCode)}</td><td>{cell(row.batchUnique)}</td><td>{cell(row.billSlNo)}</td><td>{cell(row.supplierDescription)}</td><td><div>{cell(row.qty)}</div>{(Number(row.soldQty) > 0 || (row.currentStockQty != null && Number(row.currentStockQty) !== Number(row.qty))) && <div className="text-[11px] text-slate-500">Stock: {row.currentStockQty}{Number(row.soldQty) > 0 ? ` · Sold: ${row.soldQty}` : ''}</div>}</td><td>{cell(row.uom)}</td><td>{cell(row.hsn)}</td><td>{cell(row.purRate)}</td><td>{cell(row.finalNet)}</td><td>{cell(row.gst)}</td><td>{cell(row.retailPrice)}</td><td>{cell(row.offerPrice)}</td><td>{/* the unit's own stored barcodeNo ("9A1163") - never barcodeGenerated */}{cell(row.barcodeNo)}</td>{SHOW_BARCODE_GENERATED && <td>{/* what its label encodes and prints */}{cell(encodedBarcodeValue(row))}</td>}<td><button type="button" className="text-brand-link underline" onClick={openBarcode}>{isLocked ? 'View' : 'Edit'}</button></td></tr>)}
            </tbody></table>
          ) : (
            <table className="dt min-w-[900px]">
              <thead>
                <tr>
                  {['Sl No', 'Bill Sl No.', 'Item Name', 'QTY', 'Before GST Amount', 'GST Amount', 'Net Amount'].map((heading) => <th key={heading}>{heading}</th>)}
                </tr>
              </thead>
              <tbody>
                {summaryRows.length === 0 && (
                  <tr><td colSpan={7} className="dt-empty">
                    {data.importedFrom
                      ? 'The summary is derived from the barcode items, and none were included for this GRC in the historical import.'
                      : 'No summary items yet.'}
                  </td></tr>
                )}
                {summaryRows.map((row, index) => (
                  <tr key={row._id || `${row.billSlNo}-${index}`}>
                    <td>{index + 1}</td>
                    <td>{cell(row.billSlNo)}</td>
                    <td>{cell(row.itemName || row.supplierDescription || row.itemCode)}</td>
                    <td>{row.qty.toFixed(2)}</td>
                    <td>{row.beforeGst.toFixed(2)}</td>
                    <td>{row.gstAmount.toFixed(2)}</td>
                    <td>{row.netAmount.toFixed(2)}</td>
                  </tr>
                ))}
                {summaryRows.length > 0 && (
                  <tr className="font-semibold">
                    <td colSpan={3}>Total</td>
                    <td>{summary.quantity.toFixed(2)}</td>
                    <td>{summary.taxable.toFixed(2)}</td>
                    <td>{summary.gst.toFixed(2)}</td>
                    <td>{summary.net.toFixed(2)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card mt-4">
        <div className="card-body p-0">
          <table className="w-full border-collapse text-[13.5px]">
            <tbody>
              <tr className="border-b border-line bg-[#f4f5f6]">
                <td className="w-[22%] border-r border-line py-2 pr-3 text-right text-brand-link">Taxable Value</td>
                <td className="w-[22%] border-r border-line" />
                <td className="w-[20%] border-r border-line" />
                <td className="w-[18%] border-r border-line text-center text-brand-link">+</td>
                <td className="py-2 pr-3 text-right text-brand-link">{totalTaxable.toFixed(2)}</td>
              </tr>
              <tr className="border-b border-line">
                <td className="border-r border-line py-2 pr-3 text-right text-brand-link">Discount(%)</td>
                <td className="border-r border-line" />
                <td className="border-r border-line px-3 py-1"><input className="f-input h-8 disabled:bg-slate-100" type="number" disabled={isLocked} readOnly={isLocked} value={data.discountPercent || ''} onChange={(e) => set('discountPercent', e.target.value)} onWheel={(e) => e.currentTarget.blur()} /></td>
                <td className="border-r border-line text-center text-brand-link">-</td>
                <td className="py-2 pr-3 text-right text-brand-link">{discountAmount.toFixed(2)}</td>
              </tr>
              <tr className="border-b border-line bg-[#f4f5f6]">
                <td className="border-r border-line py-2 pr-3 text-right text-brand-link">Round Off Discount(Amt)</td>
                <td className="border-r border-line" />
                <td className="border-r border-line px-3 py-1"><input className="f-input h-8 disabled:bg-slate-100" type="number" disabled={isLocked} readOnly={isLocked} value={data.roundOffDiscount || ''} onChange={(e) => set('roundOffDiscount', e.target.value)} onWheel={(e) => e.currentTarget.blur()} /></td>
                <td className="border-r border-line text-center text-brand-link">-</td>
                <td className="py-2 pr-3 text-right text-brand-link">{roundOffDiscount.toFixed(2)}</td>
              </tr>
              <tr className="border-b border-line">
                <td colSpan={2} className="border-r border-line py-2 pr-3 text-right text-brand-link">CGST + SGST{gstSplit}</td>
                <td className="border-r border-line text-center text-brand-link">+</td>
                <td className="border-r border-line" />
                <td className="py-2 pr-3 text-right text-brand-link">{totalGst.toFixed(2)}</td>
              </tr>
              <tr className="border-b border-line bg-[#f4f5f6]">
                <td className="border-r border-line py-2 pr-3 text-right text-brand-link">Freight charges BEFORE GST (Amt)</td>
                <td className="border-r border-line" />
                <td className="border-r border-line px-3 py-1"><input className="f-input h-8 text-center disabled:bg-slate-100" type="number" disabled={isLocked} readOnly={isLocked} value={data.freightAmount || 0} onChange={(e) => set('freightAmount', e.target.value)} onWheel={(e) => e.currentTarget.blur()} /></td>
                <td className="border-r border-line text-center text-brand-link">+</td>
                <td className="py-2 pr-3 text-right text-brand-link">{freightBeforeGst.toFixed(2)}</td>
              </tr>
              <tr className="border-b border-line">
                <td colSpan={4} className="border-r border-line py-2 pr-3 text-right text-brand-link">Round Off</td>
                <td className="py-2 pr-3 text-right text-brand-link">{roundOff.toFixed(2)}</td>
              </tr>
              <tr className="bg-[#f4f5f6]">
                <td colSpan={4} className="border-r border-line py-2 pr-3 text-right font-semibold text-brand-link">Net Purchases Value</td>
                <td className="py-2 pr-3 text-right font-semibold text-brand-link">{netPurchasesValue.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
          {invoiceStatus && <div className="px-4 pt-3 text-sm text-cell">{invoiceStatus}</div>}
          <div className="flex flex-wrap justify-end gap-2 px-4 py-3">
            <button type="button" className="btn bg-[#198754] text-white disabled:cursor-not-allowed disabled:opacity-50" onClick={(e) => { e.preventDefault(); generatePurchaseInvoice(); }} disabled={Boolean(invoiceId) || isHardLocked}>Generate Purchase Invoice</button>
            <button type="button" className="btn" onClick={() => router.push(`/admin/transaction/purchase/grc/print/${id}`)}>Print GRC</button>
            <button type="button" className="btn bg-[#10bddd] text-white disabled:cursor-not-allowed disabled:opacity-50" onClick={(e) => { e.preventDefault(); submit(); }} disabled={saving || isLocked} title={isLocked ? grcLock.message : undefined}>{saving ? 'Saving...' : isLocked ? 'GRC Locked' : 'Submit GRC'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}