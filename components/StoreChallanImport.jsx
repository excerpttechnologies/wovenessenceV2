'use client';

import { useRef, useState } from 'react';
import { quantityByUom } from '@/lib/storeInvoiceDisplay';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const totalsText = (items) => quantityByUom(items)
  .map(({ qty, uom }) => [number.format(qty), uom].filter(Boolean).join(' ')).join(' · ');

export default function StoreChallanImport({ rows, disabled, onImport, importedNumber }) {
  const picker = useRef(null);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState('');

  const term = search.trim().toLowerCase();
  const matches = rows.filter(row => {
    const date = String(row.dcDate || '').slice(0, 10);
    const partial = row.items.some(line => line.billedQty > 0);
    return (!status || (status === 'partial') === partial)
      && (!from || date >= from) && (!to || date <= to)
      && (!term || [row.dcNo, ...row.items.flatMap(line => [line.barcodeNo, line.itemCode])]
        .some(value => String(value || '').toLowerCase().includes(term)));
  });
  const canImport = matches.some(row => row._id === selected);

  function importSelected() {
    if (!canImport) return;
    picker.current.close();
    onImport(selected);
  }

  return <>
    <button type="button" className="btn btn-outline" disabled={disabled}
      onClick={() => { setSelected(''); picker.current.showModal(); }}>Import DC</button>
    {importedNumber && <strong className="ml-3">{importedNumber}</strong>}
    <dialog ref={picker} aria-labelledby="store-import-title"
      className="m-auto max-h-[90vh] w-full max-w-6xl rounded-lg border border-line p-5 backdrop:bg-black/40">
      <div className="flex items-center justify-between gap-3">
        <h2 id="store-import-title" className="text-base font-bold">Import Delivery Challan</h2>
        <button className="btn btn-ghost" type="button" onClick={() => picker.current.close()}>Close</button>
      </div>
      <div className="my-3 grid gap-3 md:grid-cols-4">
        <label>Search<input className="f-input" placeholder="DC, barcode or item code" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label>From<input className="f-input" type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label>To<input className="f-input" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        <label>Status<select className="f-input" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All eligible</option><option value="pending">Pending Invoice</option><option value="partial">Partially Invoiced</option>
        </select></label>
      </div>
      <div className="max-h-[55vh] overflow-auto">
        <table className="dt dt-nowrap-head">
          <thead><tr>{['Select', 'DC Number', 'DC Date', 'Source Location', 'Destination Location', 'Total Items', 'Total Quantity', 'Pending Invoice Quantity', 'Status']
            .map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{matches.map(row => {
            const pending = row.items.map(line => ({ ...line, qty: Math.max(0, line.qty - (line.billedQty || 0)) })).filter(line => line.qty > 0);
            return <tr key={row._id}>
              <td><input type="checkbox" aria-label={'Select ' + row.dcNo} checked={selected === row._id}
                onChange={e => setSelected(e.target.checked ? row._id : '')} /></td>
              <td>{row.dcNo}</td><td>{row.dcDate ? new Date(row.dcDate).toLocaleDateString('en-GB') : '—'}</td>
              <td>{row.sourceLocationName || '—'}</td><td>{row.toLocationName || '—'}</td><td>{row.items.length}</td>
              <td>{totalsText(row.items)}</td><td>{totalsText(pending)}</td>
              <td>{row.items.some(line => line.billedQty > 0) ? 'Partially Invoiced' : 'Pending Invoice'}</td>
            </tr>;
          })}</tbody>
        </table>
        {!matches.length && <p className="p-3 text-sm">No eligible challans match these filters.</p>}
      </div>
      <div className="mt-3 flex justify-end">
        <button className="btn btn-primary" type="button" disabled={!canImport} onClick={importSelected}>Import</button>
      </div>
    </dialog>
  </>;
}
