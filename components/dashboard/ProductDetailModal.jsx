'use client';

import { useEffect } from 'react';
import styles from './dashboard.module.css';
import BarcodeSvg from '@/components/BarcodeSvg';
import { Glyph } from './ui';
import { count, dateLabel, inr, units } from './format';

function quantityText(rows, empty = 'Not recorded') {
  const list = (rows || []).filter((row) => Number(row.qty) !== 0);
  if (!list.length) return empty;
  return list
    .map((row) => `${count(row.qty, Number(row.qty) % 1 === 0 ? 0 : 2)} ${row.uom || 'units'}`)
    .join(' + ');
}

function contactText(supplier) {
  return [supplier?.mobile, supplier?.email].filter(Boolean).join(' · ');
}

export default function ProductDetailModal({ product, onClose }) {
  useEffect(() => {
    if (!product) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [product, onClose]);

  if (!product) return null;

  const latest = product.latestSupplier;
  const history = product.supplierHistory || [];
  const attributed = (product.suppliers || []).filter((row) => row.supplierId);
  const unidentified = (product.suppliers || []).find((row) => !row.supplierId);

  return (
    <div
      className={styles.modalBackdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className={`${styles.modal} ${styles.modalWide}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-detail-title"
      >
        <div className={styles.modalHead}>
          <span className={styles.modalKicker}>
            <Glyph name="package" size={13} /> Product detail
          </span>
          <button type="button" className={styles.modalClose} onClick={onClose} aria-label="Close product detail">
            <Glyph name="close" size={15} />
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.modalTitleRow}>
            <div>
              <h2 id="product-detail-title" className={styles.modalTitle}>{product.name}</h2>
              <p className={styles.modalSummary}>
                Item code <b>{product.code || 'Not recorded'}</b>
                {product.uom ? <> · UOM <b>{product.uom}</b></> : null}
              </p>
            </div>
            <span className={styles.categoryPill}>{product.category}</span>
          </div>

          <div className={styles.barcodeBox}>
            <div className={styles.barcodeGraphic}>
              {product.barcode ? (
                <BarcodeSvg
                  value={product.barcode}
                  height={40}
                  width={1.15}
                  quietZone={8}
                  preserveAspectRatio="none"
                />
              ) : null}
            </div>
            <div className={styles.barcodeText}>
              {product.barcode ? (
                <>
                  <span className={styles.barcodeValue}>{product.barcode}</span>
                  {product.barcodeGenerated ? (
                    <span className={styles.barcodeRef}>Internal ref: {product.barcodeGenerated}</span>
                  ) : null}
                  <span className={styles.barcodeRef}>
                    {product.barcodeUnitCount > 1
                      ? `Representative sold unit — ${count(product.barcodeUnitCount)} sold barcodes observed.`
                      : 'Barcode of the sold unit.'}
                  </span>
                </>
              ) : (
                <span className={styles.barcodeEmpty}>
                  No sold-unit barcode was recorded for this product in the selected period.
                </span>
              )}
            </div>
          </div>

          <div className={styles.detailMetrics}>
            <div className={styles.detailMetric}>
              <span className={styles.detailMetricLabel}>Net quantity</span>
              <div className={styles.detailMetricValue}>{units(product.units, product.uomLabel)}</div>
            </div>
            <div className={styles.detailMetric}>
              <span className={styles.detailMetricLabel}>Revenue</span>
              <div className={styles.detailMetricValue}>{inr(product.revenue)}</div>
            </div>
            <div className={styles.detailMetric}>
              <span className={styles.detailMetricLabel}>Transactions</span>
              <div className={styles.detailMetricValue}>{count(product.transactions)}</div>
            </div>
            <div className={styles.detailMetric}>
              <span className={styles.detailMetricLabel}>Sales / day</span>
              <div className={styles.detailMetricValue}>
                {count(product.velocity, product.velocity % 1 === 0 ? 0 : 2)} <small>{product.uom || 'units'}</small>
              </div>
            </div>
            <div className={styles.detailMetric}>
              <span className={styles.detailMetricLabel}>Frequency</span>
              <div className={styles.detailMetricValue}>
                {count(product.frequency, 2)} <small>orders / day</small>
              </div>
            </div>
            <div className={styles.detailMetric}>
              <span className={styles.detailMetricLabel}>Last sold</span>
              <div className={styles.detailMetricValue}>{product.lastSoldAt ? dateLabel(product.lastSoldAt) : 'N/A'}</div>
            </div>
          </div>

          <div className={styles.detailSection}>
            <div className={styles.detailSectionHead}>
              <h3 className={styles.detailSectionTitle}>Supplier traceability</h3>
              <span className={styles.detailSectionNote}>
                Attribution uses the sold barcode first, then purchase history.
              </span>
            </div>

            {latest ? (
              <div className={styles.detailFootnote} style={{ marginTop: 0 }}>
                <b>Latest supplier:</b> {latest.supplierName}
                {latest.supplierCode ? ` (${latest.supplierCode})` : ''}
                {latest.latestPurchaseDate ? ` · last purchase ${dateLabel(latest.latestPurchaseDate)}` : ' · purchase date not recorded'}
                {contactText(latest) ? ` · ${contactText(latest)}` : ''}
              </div>
            ) : (
              <div className={`${styles.detailFootnote} ${styles.detailWarn}`}>
                <b>Supplier Not Identified.</b> No sold barcode carries a supplier and the item&apos;s purchase history does not resolve to one supplier, so no supplier is guessed.
              </div>
            )}

            {history.length ? (
              <div className={styles.detailTableWrap} style={{ marginTop: 8 }}>
                <table className={styles.detailTable}>
                  <thead>
                    <tr>
                      <th scope="col">Supplier</th>
                      <th scope="col">Last purchase</th>
                      <th scope="col">Purchase quantity</th>
                      <th scope="col">GRC references</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((supplier) => (
                      <tr key={`${supplier.supplierId || 'unknown'}`}>
                        <td>
                          <span className={styles.detailSupplierName}>{supplier.supplierName}</span>
                          {supplier.supplierCode ? (
                            <span className={styles.detailSupplierMeta}>Code {supplier.supplierCode}</span>
                          ) : null}
                          {contactText(supplier) ? (
                            <span className={styles.detailSupplierMeta}>{contactText(supplier)}</span>
                          ) : null}
                          {supplier.isLatest ? <span className={styles.latestTag}>Latest</span> : null}
                        </td>
                        <td>{supplier.lastPurchaseDate ? dateLabel(supplier.lastPurchaseDate) : 'N/A'}</td>
                        <td>{quantityText(supplier.purchaseQtyByUom)}</td>
                        <td>
                          <div className={styles.detailGrcList}>
                            {(supplier.grcRefs || []).map((grc, index) => (
                              <span key={`${supplier.supplierId}-${grc.grcId || grc.grcNo || index}`} className={styles.detailGrcTag}>
                                {grc.grcNo || 'GRC not recorded'}
                                {grc.qtyByUom?.length ? ` · ${quantityText(grc.qtyByUom)}` : ''}
                              </span>
                            ))}
                            {supplier.grcCount > (supplier.grcRefs || []).length ? (
                              <span className={styles.detailGrcTag}>+{supplier.grcCount - (supplier.grcRefs || []).length} more</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {attributed.length || unidentified ? (
              <p className={styles.legendContact} style={{ marginTop: 7 }}>
                Sales attributed in this period:{' '}
                {attributed.map((row) => `${row.supplierName} (${inr(row.revenue)})`).join(', ')}
                {attributed.length && unidentified ? '; ' : ''}
                {unidentified ? `Supplier Not Identified (${inr(unidentified.revenue)})` : ''}.
              </p>
            ) : null}
          </div>

          <div className={styles.detailSection}>
            <div className={styles.detailSectionHead}>
              <h3 className={styles.detailSectionTitle}>Sales history</h3>
              <span className={styles.detailSectionNote}>Most recent {product.salesHistory?.length || 0} transactions in this selection.</span>
            </div>
            {product.salesHistory?.length ? (
              <div className={styles.detailTableWrap}>
                <table className={styles.detailTable}>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Document</th>
                      <th scope="col">Source</th>
                      <th scope="col" className={styles.num}>Quantity</th>
                      <th scope="col" className={styles.num}>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.salesHistory.map((sale, index) => (
                      <tr key={`${sale.docNo || sale.date}-${index}`}>
                        <td>{sale.date ? dateLabel(sale.date) : 'N/A'}</td>
                        <td>{sale.docNo || 'Not recorded'}</td>
                        <td style={{ textTransform: 'capitalize' }}>{String(sale.source || '').replace(/_/g, ' ')}</td>
                        <td className={styles.num}>{units(sale.units, product.uomLabel)}</td>
                        <td className={styles.num}>{inr(sale.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={styles.legendContact}>No individual sale document is available for this product.</p>
            )}
          </div>

          <p className={styles.modalNote}>
            Net quantity deducts POS and sales returns. Pieces and metres are never added together.
            Supplier attribution is not estimated: a sale line is counted once, against the supplier
            proven by its sold barcode or a single-supplier purchase history.
          </p>
        </div>

        <div className={styles.modalFoot}>
          <button type="button" className={styles.btnGhost} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
