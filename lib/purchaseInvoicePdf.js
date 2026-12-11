const MARGIN = 9;
const WIDTH = 210 - 2 * MARGIN;
const HEIGHT = 297 - 2 * MARGIN;

// Reuse the preview's actual table, typography and data for every PDF page.
// Measure rows at A4 width; long item names may take more than one line.
function invoicePages(documentElement, staging) {
  const page = documentElement.cloneNode(true);
  staging.append(page);
  const fits = () => {
    const { height, width } = page.getBoundingClientRect();
    return height <= (HEIGHT - 1) * width / WIDTH;
  };
  const pages = [];
  const finish = () => { pages.push(page.cloneNode(true)); };
  const items = page.querySelector('.pi-items');
  const itemBody = items.tBodies[0];
  const end = page.querySelector('.pi-end');
  const itemRows = Array.from(itemBody.rows);
  end.remove();
  itemBody.replaceChildren();
  const addRows = (body, rows) => {
    for (const row of rows) {
      body.append(row);
      if (fits()) continue;
      row.remove();
      if (!body.rows.length) throw new Error('An invoice row is too tall for an A4 page.');
      finish();
      body.replaceChildren(row);
      if (!fits()) throw new Error('An invoice row is too tall for an A4 page.');
    }
  };
  addRows(itemBody, itemRows);
  page.append(end);
  if (fits()) {
    finish();
    return pages;
  }

  end.remove();
  finish();
  items.remove();
  page.append(end);
  if (fits()) {
    finish();
    return pages;
  }

  // A long HSN summary repeats its header. Keep its total, payable amount,
  // amount in words and signature together on the last page.
  const taxTable = end.querySelector('.pi-taxes');
  const taxBody = taxTable.tBodies[0];
  const taxRows = Array.from(taxBody.rows);
  const taxTotal = taxTable.tFoot;
  const money = end.querySelector('.pi-money');
  const footer = end.querySelector('.pi-footer');
  taxBody.replaceChildren();
  taxTotal.remove();
  money.remove();
  footer.remove();
  addRows(taxBody, taxRows);
  taxTable.append(taxTotal);
  end.querySelector('.pi-summary').append(money);
  end.append(footer);
  if (!fits()) {
    taxTotal.remove();
    money.remove();
    footer.remove();
    finish();
    taxBody.replaceChildren();
    taxTable.append(taxTotal);
    end.querySelector('.pi-summary').append(money);
    end.append(footer);
  }
  if (!fits()) throw new Error('The invoice totals are too tall for an A4 page.');
  finish();
  return pages;
}

function withInvoicePages(documentElement, usePages) {
  const staging = document.createElement('div');
  staging.className = 'pi-pdf-stage';
  staging.setAttribute('aria-hidden', 'true');
  document.body.append(staging);
  try {
    return usePages(invoicePages(documentElement, staging));
  } finally {
    staging.remove();
  }
}

export function printPurchaseInvoice(documentElement) {
  const wrapper = document.createElement('div');
  wrapper.className = 'print-doc-wrapper pi-print-root';
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-200vw';
  withInvoicePages(documentElement, (pages) => wrapper.append(...pages));
  const cleanup = () => {
    wrapper.remove();
    document.body.classList.remove('pi-printing-pages');
    window.removeEventListener('afterprint', cleanup);
  };
  document.body.append(wrapper);
  document.body.classList.add('pi-printing-pages');
  window.addEventListener('afterprint', cleanup, { once: true });
  try {
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}

export async function downloadPurchaseInvoicePdf(documentElement, invoiceNumber) {
  await document.fonts.ready;
  const { default: html2pdf } = await import('html2pdf.js');
  const pages = withInvoicePages(documentElement, (measured) => measured);
  const options = {
    margin: MARGIN,
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    image: { type: 'png' },
    html2canvas: { scale: 2, backgroundColor: '#fff' },
  };
  let pdf;
  for (const page of pages) {
    const canvas = await html2pdf().set(options).from(page).toCanvas().get('canvas');
    if (!pdf) {
      pdf = await html2pdf().set(options).from(canvas, 'canvas').toPdf().get('pdf');
    } else {
      pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', MARGIN, MARGIN, WIDTH, WIDTH * canvas.height / canvas.width);
    }
    canvas.width = canvas.height = 0;
  }
  const number = String(invoiceNumber || '').trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
  pdf.save(number ? `Purchase_Invoice_${number}.pdf` : 'Purchase_Invoice.pdf');
}
