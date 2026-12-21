export const POS_TRANSACTION_CHANGED = 'orbit.pos.transactionChanged';

export function notifyPosTransactionChanged() {
  window.dispatchEvent(new Event(POS_TRANSACTION_CHANGED));
  try { window.localStorage.setItem(POS_TRANSACTION_CHANGED, String(Date.now())); } catch { /* focus restores stale tabs */ }
}
