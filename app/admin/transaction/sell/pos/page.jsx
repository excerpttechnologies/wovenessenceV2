'use client';
import { useEffect, useMemo, useState } from 'react';
import ListView from '@/components/ListView';
import Icon from '@/components/Icon';
import PosInvoiceView from '@/components/PosInvoiceView';
import PosPaymentsView from '@/components/PosPaymentsView';
import PosReturnView from '@/components/PosReturnView';
import PosReturnPaymentsView from '@/components/PosReturnPaymentsView';
import { useScope } from '@/components/ScopeContext';
import { POS_TRANSACTION_CHANGED } from '@/lib/posRefresh';

/* Pos - list. Columns declared here, not fetched from a registry. */

/* WHEN THE BILL WAS RUNG UP - the day and the clock, from two fields.

   They mean different things and only one of them carries a time:

     date       the business date the till's date picker holds. Stored at
                midnight, ALWAYS - so asking for it as a datetime prints
                00:00:00 against every bill on the screen.
     createdAt  written by the timestamps option on models/PosInvoice.js when
                the invoice is saved. This is the real moment of the sale.

   So the day comes from `date`, which is also what the Start Date / End Date
   filter matches - taking the day from createdAt instead would put a row in
   the column that a search for its own date would not find - and the clock
   comes from createdAt.

   The time is shown ONLY when the two fall on the same day. A bill dated
   yesterday but rung up this morning would otherwise be stamped with a time
   belonging to a different day, which is worse than showing no time at all.

   Read with the local getters, exactly as fmt('date') in lib/format.js does,
   so the day this prints is the same day the column printed before. */
/* The Archive button on each bill (moves to Archive -> POS Bills). HIDDEN for now
   (client, 23-10-2026) - set to true to show it again; the code behind it is kept. */
const SHOW_ARCHIVE = false;

/* The Delete button (permanent deletion with stock reversal). Shown when the
   user has DELETE permission on POS. */
const SHOW_DELETE = true;

const pad = (n) => String(n).padStart(2, '0');
const sameDay = (a, b) => a.getFullYear() === b.getFullYear()
  && a.getMonth() === b.getMonth()
  && a.getDate() === b.getDate();

const billedAt = (row) => {
  if (!row.date) return '';
  const day = new Date(row.date);
  if (Number.isNaN(day.getTime())) return String(row.date);

  const text = pad(day.getDate()) + '-' + pad(day.getMonth() + 1) + '-' + day.getFullYear();

  const at = row.createdAt ? new Date(row.createdAt) : null;
  if (!at || Number.isNaN(at.getTime()) || !sameDay(day, at)) return text;

  /* to the SECOND. Two bills rung up in the same minute are ordinary at a
     counter, and without seconds the list gives no way to tell which came
     first - the rows are sorted on it, so the order looked arbitrary.

     On a 12-HOUR clock. Note the two cases a naive `hours % 12` gets wrong,
     both of which are trading hours: midday is 12 PM, not 0 PM, and midnight
     is 12 AM. `|| 12` turns the zero back into twelve for both. */
  const hours24 = at.getHours();
  const suffix = hours24 < 12 ? 'AM' : 'PM';
  const hours12 = hours24 % 12 || 12;

  return text + ' ' + pad(hours12) + ':' + pad(at.getMinutes()) + ':' + pad(at.getSeconds()) + ' ' + suffix;
};

/* WHAT THE BILL WAS ACTUALLY PAID WITH.

   Read from the payments array, NOT from billingType. billingType is the
   dropdown at the top of the till and stays on whatever it was left at -
   invoice 0045 is stored as Cash while its only payment is 600 on UPI/Card,
   so trusting it would print the wrong method on the screen.

   Multiple Pay writes a row for EVERY method it offers, including the ones
   left empty, so only rows carrying an amount count. Repeats are collapsed:
   a bill split across two cash entries is still cash, and a genuine split
   reads "CASH + UPI/CARD".

   Falls back to billingType for a bill with no payment rows at all - older
   invoices predate the Multiple Pay dialog - and to nothing when there is
   neither, rather than inventing a method. */
const payModes = (row) => {
  const used = (row.payments || [])
    .filter((p) => Number(p.amount || 0) > 0)
    .map((p) => String(p.method || '').trim())
    .filter(Boolean);
  const unique = [...new Set(used)];
  return unique.length ? unique : (String(row.billingType || '').trim() ? [String(row.billingType || '').trim()] : []);
};

/* The mark each method shows as (user, 30-09-2026: icons, not the
   "CASH + UPI/CARD" text). Matched loosely because the names are free text
   on the payments rows; a method none of these fit keeps its name as a tiny
   label rather than being dropped. */
const methodIcon = (method) => {
  const m = method.toLowerCase();
  if (m.includes('loyalty') || m.includes('point')) return { icon: 'star', bg: '#f59e0b' };
  if (m.includes('upi') || m.includes('card') || m.includes('paytm') || m.includes('phonepe') || m.includes('gpay')) return { icon: 'card', bg: '#2563a9' };
  if (m.includes('bank') || m.includes('deposit')) return { icon: 'bank', bg: '#7c3aed' };
  if (m.includes('cash')) return { icon: 'cash', bg: '#16a34a' };
  return null;
};

const PayMarks = ({ row }) => {
  const modes = payModes(row);
  if (!modes.length) return null;
  return (
    <span className="inline-flex items-center gap-1">
      {modes.map((method) => {
        const mark = methodIcon(method);
        /* a small coloured chip per method - green cash, blue card, violet
           bank, amber points - with the exact name on hover. A method none
           of them fit keeps its name in a grey pill rather than vanishing. */
        return mark
          ? (
            <span
              key={method}
              title={method}
              aria-label={method}
              className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-white"
              style={{ backgroundColor: mark.bg }}
            >
              <Icon name={mark.icon} size={11} stroke={2} />
            </span>
          )
          : (
            <span key={method} title={method} className="rounded-full bg-pillgrey px-1.5 text-[9.5px] font-semibold uppercase text-inkmuted">
              {method}
            </span>
          );
      })}
    </span>
  );
};

/* HOW MUCH OF IT HAS BEEN COLLECTED.

   paymentStatus is written by the till and holds two words on file - 'Paid'
   and 'Part Paid'. Only a fully settled bill gets the tick: a tick against a
   bill still owing 597.80 would read as settled at a glance, which is the one
   thing this line exists to prevent. Part Paid says so in amber instead, with
   no mark.

   An unrecognised status is shown as it stands, uncoloured, rather than being
   forced into one of the two - a status this screen has not seen before is
   not something to guess at. */
const PAID_LOOK = {
  paid: { tick: true, className: 'text-okgreen' },
  'part paid': { tick: false, className: 'text-warnyellow' },
};

const CONFIG = {
  title: "Pos",
  basePath: '/admin/',
  slugPath: "transaction/sell/pos",
  endpoint: '/api/sell-pos',
  /* numbered pager with Rows-per-page, and every column header sorts on
     click (components/ListView.jsx) */
  pager: 'numbered',
  sortable: true,
  fixedQuery: { includeReturns: 1 },
  scope: ["business","location","finYear"],
  addHref: "/admin/pos/add",
  /* the till opens in its own browser tab, so the list stays open here */
  addNewTab: true,
  actionPosition: "right",
  nowrapHead: true,
  /* three different destinations - view, payments, print - shown side by
     side rather than behind one Action menu. */
  actionVariant: "buttons",
  actionMenu: [
    /* View opens in a popup over the list - see the page component below.
       The stand-alone /pos/view/<id> page still works for direct links. */
    { label: "View", icon: "eye" },
    /* also a popup; /pos/payment/<id> still works for direct links */
    { label: "View Payments", icon: "ledger" },
    /* Edit reopens the bill in the till (?invoice=<id>); the till saves back
       through PUT /api/sell-pos/<id>, which now supports full item editing
       with stock reconciliation. */
    { label: "Edit", icon: "pencil", need: "update", to: (row) => `/admin/pos/add?invoice=${row._id}` },
    { label: "Print Invoice", icon: "printer", to: (row) => `/admin/transaction/sell/pos/print/${row._id}` },
    /* Archive and Delete are added dynamically in the page component based on
       SHOW_ARCHIVE / SHOW_DELETE flags and permissions. */
  ],
  /* THE BOXES ABOVE THE LIST. Filled from the endpoint's `summary`, so they
     cover every invoice the filter matches rather than the page on screen -
     and because they follow the filter, setting Start and End Date to one day
     turns them into that day's takings.

     Five, in the order a counter reads them: how many bills, what they came
     to, how much of it is in hand, what is still owed, and how many pieces
     went out. Collected and Outstanding are kept apart rather than shown as
     one net figure, because a day can be busy and still leave money on the
     counter - which is exactly what the two numbers together say. */
  summaryCards: [
    { k: 'count', label: 'Total Invoices', breakdown: 'countBy', breakdownSide: 'right', icon: 'voucher', color: '#2563a9' },
    { k: 'netSales', label: 'Total Amount · Net Sales', f: 'amount', breakdown: 'salesBy', breakdownSide: 'right', icon: 'chart', color: '#7c3aed' },
    { k: 'paid', label: 'Collected', f: 'amount', breakdown: 'paidBy', breakdownSide: 'right', icon: 'cash', color: '#16a34a' },
    { k: 'qtyHeadline', label: 'Qty Sold', icon: 'box', color: '#f59e0b' },
  ],
  filters: [
    { k: "invoiceNo", label: "Invoice No", type: "text" },
    { k: "cashier", label: "Cashier", type: "text" },
    /* the list (and so the cards) opens on TODAY's bills (user, 05-10-2026); clear the dates
       to see older ones - Reset brings it back to today */
    { k: "startDate", label: "Start Date", type: "date", def: "today" },
    { k: "endDate", label: "End Date", type: "date", def: "today" },
  ],
  columns: [
    /* Business and Location are not listed: this screen is already scoped by
       the company and location pickers in the top bar, so every row repeated
       the same two values and cost the columns that vary their width. The
       fields are still returned by the API and still exported. */
    /* no `f`: `value` has already produced the finished text, and fmt()
       passes an unformatted value straight through. The exports pick up the
       same string, so a downloaded sheet carries the time too. */
    { k: "date", t: "Date", value: billedAt },
    { k: "invoiceNo", t: "Invoice No" },
    { k: "transactionType", t: "Transaction Type", render: (row) => (
      <span className={'font-semibold ' + ({ RETURN: 'text-danger', EXCHANGE: 'text-brand', SALE: 'text-okgreen' }[row.transactionType] || '')}>{row.transactionType}</span>
    ) },
    { k: "parentInvoice", t: "Original Invoice" },
    { k: "cashierName", t: "Cashier" },
    { k: "locationName", t: "Location" },
    { k: "counterName", t: "Counter" },
    { k: "customerName", t: "Customer Name" },
    { k: "customerContact", t: "Customer Contact" },
    /* Recorded at billing (Offline Store unless the till says Instagram).
       Exports read the same field, so a downloaded list can be checked
       against the dashboard's channel report. */
    {
      k: "salesChannel",
      t: "Channel",
      value: (row) => (String(row.salesChannel || '') === 'instagram' ? 'Instagram' : 'Offline Store'),
    },
    /* who sold it - every sales person on the bill's lines, once each */
    
    /* how many lines the bill carries */
    // { k: "totalItems", t: "Total Items" },
    // { k: "salesPersonName", t: "Sales Person" },
    // { k: "exempted", t: "Exempted", f: "yesno" },
    // { k: "billingType", t: "Billing Type" },
    // { k: "paymentStatus", t: "Payment Status" },
    /* The amount, and under it how it was paid. `f` is kept so the CSV and
       Excel exports still write a plain "260" - exportRows formats from
       the field and never calls render. */
    {
      k: "totalAmount",
      t: " Amount",
      f: "amount",
      render: (r) => {
        if (r.transactionType === 'RETURN') {
          const value = Math.abs(Number(r.totalAmount || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          return <span className="inline-flex flex-col font-semibold text-danger"><span>−₹{value}</span><span className="text-[11px]">{r.paymentStatus}</span></span>;
        }
        const status = String(r.paymentStatus || '').trim();
        const look = PAID_LOOK[status.toLowerCase()] || { tick: false, className: 'text-inkmuted' };
        const amt = Math.round(((Number(r.totalAmount || 0)) + Number.EPSILON) * 100) / 100;
        const amtText = Number.isInteger(amt) ? String(amt) : amt.toFixed(2);
        return (
          <span className="inline-flex flex-col gap-0.5 leading-tight">
            <span className="font-semibold text-okgreen">
              {'₹' + amtText}
            </span>
            {status && (
              <span className={'inline-flex items-center gap-1 text-[11px] font-semibold ' + look.className}>
                {look.tick && <Icon name="checkCircle" size={12} />}
                {status}
              </span>
            )}
            <PayMarks row={r} />
          </span>
        );
      },
    },
    { k: "periodNet", t: "Net in Period", f: "amount" },

     { k: "totalItems", t: "Total Items" },
    { k: "salesPersonName", t: "Sales Person" },
    // { k: "paid", t: "Paid", f: "wholeAmount" },
    //  { k: "sellDue", t: "Sell Due", f: "wholeAmount" },
  ],
};

export default function TransactionSellPosListPage() {
  const { can, permsReady } = useScope();
  const mayReadReturns = permsReady && can('/admin/transaction/sell/pos-return', 'read');
  /* the invoice or return open in a popup, and which one: 'view' or
     'payments' for sales, 'return-view' or 'return-payments' for returns */
  const [popup, setPopup] = useState(null);   // { id, kind }
  /* bumped after a payment is edited, so Paid / Sell Due and the cards
     refresh without losing the filters */
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    const refresh = () => setReloadKey((key) => key + 1);
    const storage = (event) => { if (event.key === POS_TRANSACTION_CHANGED) refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener(POS_TRANSACTION_CHANGED, refresh);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener(POS_TRANSACTION_CHANGED, refresh);
      window.removeEventListener('storage', storage);
    };
  }, []);

  /* ARCHIVE (21-10-2026): moves the bill to Archive -> POS Bills without
     touching stock or payments. Shown last, in amber, after Print Invoice. */
  const archiveBill = async (row) => {
    if (!window.confirm('Archive bill ' + (row.invoiceNo || '') + '? It will move to Archive -> POS Bills.')) return;
    const r = await fetch('/api/sell-pos/' + row._id + '/archive', { method: 'POST' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { window.alert(d.error || 'Could not archive this bill.'); return; }
    setReloadKey((k) => k + 1);
  };

  /* DELETE (permanent): reverses stock and removes the invoice. Blocked if
     returns exist. Requires DELETE permission on POS. */
  const deleteBill = async (row) => {
    const amount = Math.round(((Number(row.totalAmount || 0)) + Number.EPSILON) * 100) / 100;
    const confirmMsg = 'Delete bill ' + (row.invoiceNo || '') + ' (₹' + amount + ')?\n\n'
      + 'This will:\n'
      + '- Reverse stock for all items\n'
      + '- Remove the invoice permanently\n\n'
      + 'This cannot be undone. Continue?';
    if (!window.confirm(confirmMsg)) return;
    const r = await fetch('/api/sell-pos/' + row._id, { method: 'DELETE' });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { window.alert(d.error || 'Could not delete this bill.'); return; }
    setReloadKey((k) => k + 1);
  };

  /* Memoised so the list keeps one cfg object - a new one on every render
     would look like a changed screen to ListView. setPopup is stable. */
  const cfg = useMemo(() => ({
    ...CONFIG,
    actionMenu: [
      ...CONFIG.actionMenu
        .map((m) => {
          const sale = { ...m, show: (row) => row.transactionType !== 'RETURN' };
          if (m.label === 'View') return { ...sale, onClick: (row) => setPopup({ id: row._id, kind: 'view' }) };
          if (m.label === 'View Payments') return { ...sale, onClick: (row) => setPopup({ id: row._id, kind: 'payments' }) };
          return sale;
        }),
      ...(SHOW_ARCHIVE ? [{ label: 'Archive', icon: 'archive', tone: 'act-amber', need: 'delete', onClick: archiveBill, show: (row) => row.transactionType !== 'RETURN' }] : []),
      ...(SHOW_DELETE ? [{ label: 'Delete', icon: 'trash', tone: 'act-red', need: 'delete', onClick: deleteBill, show: (row) => row.transactionType !== 'RETURN' }] : []),
      /* Returns get three independent read-only actions, in the same order
         and colours as the sale buttons: View Bill opens the return details
         popup, View Payments opens the refund / exchange settlement popup and
         Print Bill opens the existing return print preview. No Edit or Delete
         is offered for returns. */
      {
        label: 'View Bill', title: 'View Bill', icon: 'eye',
        show: (row) => mayReadReturns && row.transactionType === 'RETURN',
        onClick: (row) => setPopup({ id: row._id, kind: 'return-view' }),
      },
      {
        label: 'View Payments', title: 'View Payments', icon: 'ledger',
        show: (row) => mayReadReturns && row.transactionType === 'RETURN',
        onClick: (row) => setPopup({ id: row._id, kind: 'return-payments' }),
      },
      {
        label: 'Print Bill', title: 'Print Bill', icon: 'printer',
        show: (row) => mayReadReturns && row.transactionType === 'RETURN',
        to: (row) => `/admin/transaction/sell/pos-return/print/${row._id}?source=pos`,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [mayReadReturns]);

  const close = () => setPopup(null);

  return (
    <>
      <ListView cfg={cfg} reloadKey={reloadKey} />
      {popup && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onMouseDown={close}
        >
          <div
            className="my-6 w-full max-w-6xl overflow-hidden rounded-lg bg-white shadow-xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {popup.kind === 'payments' ? (
              <PosPaymentsView
                id={popup.id}
                onBack={close}
                backLabel="Close"
                onSaved={() => setReloadKey((k) => k + 1)}
              />
            ) : popup.kind === 'return-payments' ? (
              <PosReturnPaymentsView id={popup.id} onBack={close} backLabel="Close" />
            ) : popup.kind === 'return-view' ? (
              <PosReturnView id={popup.id} onBack={close} backLabel="Close" />
            ) : (
              <PosInvoiceView id={popup.id} onBack={close} backLabel="Close" />
            )}
          </div>
        </div>
      )}
    </>
  );
}
