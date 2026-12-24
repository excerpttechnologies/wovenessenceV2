
'use client';
import { useCallback, useEffect, useState } from 'react';
import Icon from '@/components/Icon';
import MultiSelect from '@/components/MultiSelect';
import { useOptions } from '@/components/useOptions';
import { useScope } from '@/components/ScopeContext';

/* Masters -> GST Report Email Schedule (user, 24-12-2026)
   Set a date + time and email address(es): at that time the server mails the
   GST Summary report (same Excel / JSON as Download All) for the chosen
   company, location and period - automatically (lib/gstReportScheduler.js).
   Repeat "Every month" sends again each month for the previous month. */

const ALL_COMPANIES = '__all__'; // All Companies (24-12-2026): every company, all locations
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function previousMonth(dateText) {
  const d = dateText ? new Date(`${dateText}T00:00`) : new Date();
  return {
    periodFrom: ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)),
    periodTo: ymd(new Date(d.getFullYear(), d.getMonth(), 0)),
  };
}

function emptyForm(business = '') {
  const now = new Date(Date.now() + 5 * 60 * 1000); // default: 5 minutes from now
  const sendDate = ymd(now);
  return {
    businessId: business, locationId: '', emails: '', format: 'excel', repeat: 'once',
    sendDate, sendTime: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    ...previousMonth(sendDate),
  };
}

const showDate = (text) => (text ? text.split('-').reverse().join('-') : '');
const showDateTime = (value) => {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : `${showDate(ymd(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const FORMAT_LABEL = { excel: 'Excel', json: 'JSON', both: 'Excel + JSON' };
const STATUS_CLASS = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  running: 'bg-blue-50 text-blue-700 border-blue-200',
  sent: 'bg-green-50 text-green-700 border-green-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
};

export default function GstReportSchedulePage() {
  const { business, businesses } = useScope();
  const [form, setForm] = useState(() => emptyForm());
  const [editId, setEditId] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const locationOptions = useOptions('companylocations', '', Boolean(form.businessId) && form.businessId !== ALL_COMPANIES, { business: form.businessId || '' });

  useEffect(() => {
    if (business) setForm((c) => (c.businessId ? c : { ...c, businessId: business }));
  }, [business]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/gst-report-schedule', { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not load the schedules.');
      setRows(body.rows || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  // refresh the status every 30 s so Pending -> Sent shows without reloading
  useEffect(() => { const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const set = (key) => (e) => setForm((c) => ({ ...c, [key]: e.target.value }));

  async function save() {
    setError(''); setNotice('');
    const sendAt = new Date(`${form.sendDate}T${form.sendTime || '00:00'}`);
    if (!form.businessId) { setError('Select a company.'); return; }
    if (Number.isNaN(sendAt.getTime())) { setError('Enter the send date and time.'); return; }
    setSaving(true);
    try {
      const res = await fetch(editId ? `/api/gst-report-schedule/${editId}` : '/api/gst-report-schedule', {
        method: editId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: form.businessId, locationId: form.locationId, emails: form.emails,
          format: form.format, repeat: form.repeat, sendAt: sendAt.toISOString(),
          periodFrom: form.periodFrom, periodTo: form.periodTo,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Could not save (server error ${res.status}).`);
      setNotice(editId ? 'Schedule updated.' : `Saved. The report will be emailed on ${showDateTime(sendAt)}.`);
      setEditId('');
      setForm(emptyForm(form.businessId));
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  function edit(row) {
    const d = new Date(row.sendAt);
    setEditId(row._id);
    setForm({
      businessId: row.allCompanies ? ALL_COMPANIES : String(row.businessId), locationId: row.locationId ? String(row.locationId) : '',
      emails: (row.emails || []).join(', '), format: row.format, repeat: row.repeat,
      sendDate: ymd(d), sendTime: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      periodFrom: row.periodFrom, periodTo: row.periodTo,
    });
    setError(''); setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function remove(row) {
    if (!window.confirm('Delete this schedule?')) return;
    setBusyId(row._id); setError(''); setNotice('');
    try {
      const res = await fetch(`/api/gst-report-schedule/${row._id}`, { method: 'DELETE' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not delete.');
      if (editId === row._id) { setEditId(''); setForm(emptyForm(form.businessId)); }
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  }

  async function sendNow(row) {
    setBusyId(row._id); setError(''); setNotice('');
    try {
      const res = await fetch(`/api/gst-report-schedule/${row._id}/send`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not send.');
      setNotice(`Sent now to ${(row.emails || []).join(', ')}.`);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <div className="mb-3">
        <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
          <Icon name="mail" size={18} /> GST Report Email Schedule
        </h2>
        <p className="text-[13px] text-inkmuted">
          Set a date, time and email - the GST Summary report is emailed automatically at that time.
        </p>
      </div>

      <section className="card">
        <div className="card-head"><span className="card-title">{editId ? 'Edit Schedule' : 'New Schedule'}</span></div>
        <div className="card-body">
          <div className="grid grid-cols-1 items-end gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-4">
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Company <span className="text-red-500">*</span></span>
              <MultiSelect mode="single" options={[{ value: ALL_COMPANIES, label: 'All Companies' }, ...(businesses || [])]} value={form.businessId || ''}
                onChange={(value) => setForm((c) => ({ ...c, businessId: value || '', locationId: '' }))}
                placeholder="Select Company" />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Business Location</span>
              <MultiSelect mode="single" options={[{ value: '', label: 'All Locations' }, ...locationOptions.options]}
                value={form.businessId === ALL_COMPANIES ? '' : form.locationId}
                disabled={!form.businessId || form.businessId === ALL_COMPANIES}
                onChange={(value) => setForm((c) => ({ ...c, locationId: value || '' }))}
                placeholder="All Locations" loading={locationOptions.loading} error={locationOptions.error} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Send Date <span className="text-red-500">*</span></span>
              <input type="date" className="f-input" value={form.sendDate}
                onChange={(e) => setForm((c) => ({ ...c, sendDate: e.target.value, ...(editId ? {} : previousMonth(e.target.value)) }))} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Send Time <span className="text-red-500">*</span></span>
              <input type="time" className="f-input" value={form.sendTime} onChange={set('sendTime')} />
            </label>
            <label className="block text-[13px] text-ink md:col-span-2">
              <span className="mb-1 block">User Email(s) <span className="text-red-500">*</span></span>
              <input type="text" className="f-input" placeholder="user@gmail.com, accounts@gmail.com"
                value={form.emails} onChange={set('emails')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Report Period From <span className="text-red-500">*</span></span>
              <input type="date" className="f-input" value={form.periodFrom} onChange={set('periodFrom')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Report Period To <span className="text-red-500">*</span></span>
              <input type="date" className="f-input" value={form.periodTo} onChange={set('periodTo')} />
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">File</span>
              <select className="f-input" value={form.format} onChange={set('format')}>
                <option value="excel">Excel</option>
                <option value="json">JSON</option>
                <option value="both">Excel + JSON</option>
              </select>
            </label>
            <label className="block text-[13px] text-ink">
              <span className="mb-1 block">Repeat</span>
              <select className="f-input" value={form.repeat} onChange={set('repeat')}>
                <option value="once">Once</option>
                <option value="monthly">Every month (previous month&apos;s report)</option>
              </select>
            </label>
            <div className="flex gap-2 xl:col-span-2">
              <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                <Icon name="mail" size={14} /> {saving ? 'Saving…' : editId ? 'Update Schedule' : 'Save Schedule'}
              </button>
              {editId && (
                <button type="button" className="btn" onClick={() => { setEditId(''); setForm(emptyForm(form.businessId)); }}>
                  Cancel
                </button>
              )}
            </div>
          </div>
          {error && <p className="mt-3 text-[13px] font-semibold text-red-600">{error}</p>}
          {notice && <p className="mt-3 text-[13px] font-semibold text-green-600">{notice}</p>}
        </div>
      </section>

      <section className="card mt-4">
        <div className="card-head"><span className="card-title">Schedules</span></div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-left text-inkmuted">
                {['Company', 'Location', 'Send At', 'Email(s)', 'File', 'Report Period', 'Repeat', 'Status', 'Actions']
                  .map((h) => <th key={h} className="px-3 py-2 font-semibold uppercase">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length && (
                <tr><td colSpan={9} className="px-3 py-4 text-center text-inkmuted">Loading…</td></tr>
              )}
              {!loading && !rows.length && (
                <tr><td colSpan={9} className="px-3 py-4 text-center text-inkmuted">No schedules yet.</td></tr>
              )}
              {rows.map((row) => (
                <tr key={row._id} className="border-b border-line align-top">
                  <td className="px-3 py-2">{row.businessName}</td>
                  <td className="px-3 py-2">{row.locationName}</td>
                  <td className="whitespace-nowrap px-3 py-2">{showDateTime(row.sendAt)}</td>
                  <td className="px-3 py-2">{(row.emails || []).join(', ')}</td>
                  <td className="px-3 py-2">{FORMAT_LABEL[row.format] || row.format}</td>
                  <td className="whitespace-nowrap px-3 py-2">{showDate(row.periodFrom)} to {showDate(row.periodTo)}</td>
                  <td className="px-3 py-2">{row.repeat === 'monthly' ? 'Every month' : 'Once'}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${STATUS_CLASS[row.status] || ''}`}>
                      {row.status}
                    </span>
                    {row.lastSentAt && <div className="mt-1 text-[11px] text-inkmuted">Last sent {showDateTime(row.lastSentAt)}</div>}
                    {row.status === 'failed' && row.lastError && <div className="mt-1 max-w-[260px] text-[11px] text-red-600">{row.lastError}</div>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <div className="flex gap-1.5">
                      <button type="button" className="btn !px-2.5 !py-1" onClick={() => edit(row)} disabled={busyId === row._id || row.status === 'running'}>Edit</button>
                      <button type="button" className="btn !px-2.5 !py-1" onClick={() => sendNow(row)} disabled={busyId === row._id}>
                        {busyId === row._id ? 'Working…' : 'Send Now'}
                      </button>
                      <button type="button" className="btn !px-2.5 !py-1 text-red-600" onClick={() => remove(row)} disabled={busyId === row._id || row.status === 'running'}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
