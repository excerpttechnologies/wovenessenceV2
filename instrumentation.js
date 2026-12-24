
/* Runs once when the Next.js server starts (user, 24-12-2026).
   Starts the GST Report Email Schedule checker (Masters -> GST Report Email
   Schedule) on the Node.js server only.

   Keep the exact `if (process.env.NEXT_RUNTIME === 'nodejs') { await import(...) }`
   form: Next.js builds this file for the edge runtime too and only drops the
   Node-only import (crypto, mongoose, nodemailer) when it is written this way.
   An early `return` instead made the edge build fail with
   "Module not found: Can't resolve 'crypto'". */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startGstScheduler } = await import('./lib/gstReportScheduler');
    startGstScheduler();
  }
}
