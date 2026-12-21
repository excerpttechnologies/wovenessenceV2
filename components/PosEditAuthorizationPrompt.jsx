'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function PosEditAuthorizationPrompt({ invoiceId }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function approve(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const credentials = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/sell-pos/' + encodeURIComponent(invoiceId), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Admin authorization could not be verified.');
        return;
      }
      router.refresh();
    } catch {
      setError('Admin authorization could not be verified.');
    } finally {
      form.elements.password.value = '';
      setBusy(false);
    }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <form onSubmit={approve} role="dialog" aria-modal="true" aria-labelledby="pos-edit-authorization-title"
        className="w-full max-w-md space-y-3 rounded-lg bg-white p-5 shadow-xl">
        <h1 id="pos-edit-authorization-title" className="text-lg font-semibold">Admin Authorization Required</h1>
        <label className="block text-sm">Admin email<input name="email" type="email" required autoComplete="username" className="f-input mt-1" /></label>
        <label className="block text-sm">Admin password<input name="password" type="password" required autoComplete="off" className="f-input mt-1" /></label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => router.replace('/admin/transaction/sell/pos')}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Verifying…' : 'Authorize'}</button>
        </div>
      </form>
    </div>
  );
}
