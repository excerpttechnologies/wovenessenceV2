'use client';

import { useState } from 'react';
import styles from './dashboard.module.css';
import { EmptyState, Glyph, SectionHead } from './ui';
import { count, dateLabel, inr, percent, units } from './format';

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

function productLine(product) {
  const qty = units(product.units, product.uom);
  return `${product.code || product.name} · ${qty}`;
}

export default function TopSuppliers({ data, loading }) {
  const [openKey, setOpenKey] = useState('');
  const rows = data?.rows || [];
  const total = Number(data?.totalRevenue || 0);

  return (
    <div className={`${styles.card} ${styles.supplierCard}`}>
      <SectionHead
        title="Top suppliers by product sales"
        subtitle="Net product value traced to the supplier who supplied the sold unit"
        badge={data ? `${count(data.supplierCount)} identified` : 'Reading'}
      />

      <div className={styles.sellingToolbar}>
        <span className={styles.sellingHint}>
          {data ? (
            <>
              Attributed {inr(data.attributedRevenue)}
              {total > 0 ? ` · ${percent(data.attributedShare)} of product value` : ''}
              {Number(data.unidentifiedRevenue) ? ` · ${inr(data.unidentifiedRevenue)} unidentified` : ''}
            </>
          ) : 'Reading the purchase register'}
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No supplier can be evidenced for this selection"
          message="A sale is attributed only when its sold barcode names a supplier, or every purchase of the item belongs to one supplier."
          icon="users"
        />
      ) : (
        <div className={styles.supplierList}>
          {rows.map((row, index) => {
            const key = row.isUnidentified ? '__unidentified__' : row.supplierId;
            const open = openKey === key;
            return (
              <div
                key={key}
                className={`${styles.supplierItem} ${open ? styles.supplierItemOpen : ''} ${row.isUnidentified ? styles.supplierUnidentified : ''}`}
              >
                <button
                  type="button"
                  className={styles.supplierItemHead}
                  onClick={() => setOpenKey(open ? '' : key)}
                  aria-expanded={open}
                >
                  <span className={`${styles.supplierRank} ${!row.isUnidentified && index === 0 ? styles.supplierRankFirst : ''}`}>
                    {row.isUnidentified ? '?' : String(index + 1).padStart(2, '0')}
                  </span>
                  <span className={styles.supplierMain}>
                    <span className={styles.supplierTitleRow}>
                      <span className={styles.supplierName} title={row.supplierName}>{row.supplierName}</span>
                      {row.supplierCode ? (
                        <span className={styles.supplierCellCode}>Code {row.supplierCode}</span>
                      ) : null}
                    </span>
                    <span className={styles.supplierMeta}>
                      {row.isUnidentified
                        ? `${count(row.productCount)} products · ${count(row.transactions)} orders · no defensible supplier link`
                        : `${count(row.productCount)} product${row.productCount === 1 ? '' : 's'} · ${count(row.transactions)} orders${contactText(row) ? ` · ${contactText(row)}` : ''}`}
                    </span>
                  </span>
                  <span className={styles.supplierRevenue}>
                    <b>{inr(row.revenue)}</b>
                    <span>{total > 0 ? percent(row.share) : 'N/A'} of product value</span>
                  </span>
                  <span className={`${styles.supplierChevron} ${open ? styles.supplierChevronOpen : ''}`}>
                    <Glyph name="chevron" size={14} />
                  </span>
                </button>

                {open ? (
                  <div className={styles.supplierDetail}>
                    {row.isUnidentified ? (
                      <div className={styles.supplierDetailBlock}>
                        <div className={styles.supplierDetailLabel}>Why unassigned</div>
                        <p className={styles.supplierDetailText}>{row.reason}</p>
                      </div>
                    ) : (
                      <>
                        <div className={styles.supplierDetailBlock}>
                          <div className={styles.supplierDetailLabel}>Contact</div>
                          <p className={styles.supplierDetailText}>
                            {contactText(row) || 'No mobile or email recorded on the supplier master.'}
                            {row.latestForProducts?.length
                              ? ` · Latest supplier for ${row.latestForProducts.length > 6
                                ? `${row.latestForProducts.slice(0, 6).join(', ')} +${row.latestForProducts.length - 6}`
                                : row.latestForProducts.join(', ')}.`
                              : ''}
                          </p>
                        </div>

                        <div className={styles.supplierDetailBlock}>
                          <div className={styles.supplierDetailLabel}>Sales in this period</div>
                          <p className={styles.supplierDetailText}>
                            {quantityText(row.unitsByUom, 'No net quantity')} · {inr(row.revenue)}
                          </p>
                        </div>

                        <div className={styles.supplierDetailBlock}>
                          <div className={styles.supplierDetailLabel}>Purchased for the sold products</div>
                          <p className={styles.supplierDetailText}>
                            {quantityText(row.purchaseQtyByUom)}
                            {row.lastPurchaseDate ? ` · last purchase ${dateLabel(row.lastPurchaseDate)}` : ' · date not recorded'}
                          </p>
                        </div>

                        {row.grcRefs?.length ? (
                          <div className={styles.supplierDetailBlock}>
                            <div className={styles.supplierDetailLabel}>GRC references</div>
                            <table className={styles.supplierDetailTable}>
                              <thead>
                                <tr>
                                  <th scope="col">GRC</th>
                                  <th scope="col">Date</th>
                                  <th scope="col">Received qty</th>
                                </tr>
                              </thead>
                              <tbody>
                                {row.grcRefs.map((grc, grcIndex) => (
                                  <tr key={`${grc.grcId || grc.grcNo || grcIndex}`}>
                                    <td>{grc.grcNo || 'Not recorded'}</td>
                                    <td>{grc.grcDate ? dateLabel(grc.grcDate) : 'N/A'}</td>
                                    <td>{quantityText(grc.qtyByUom)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            {row.grcCount > row.grcRefs.length ? (
                              <p className={styles.supplierMeta}>
                                +{row.grcCount - row.grcRefs.length} earlier GRC{row.grcCount - row.grcRefs.length === 1 ? '' : 's'} not shown
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <div className={styles.supplierDetailBlock}>
                            <div className={styles.supplierDetailLabel}>GRC references</div>
                            <p className={styles.supplierDetailText}>No GRC reference is recorded for these units.</p>
                          </div>
                        )}

                        <div className={styles.supplierDetailBlock}>
                          <div className={styles.supplierDetailLabel}>Products sold</div>
                          <p className={styles.supplierDetailText}>
                            {(row.products || []).slice(0, 5).map(productLine).join(' · ') || 'No product line recorded.'}
                          </p>
                        </div>
                      </>
                    )}

                    {row.isUnidentified && row.products?.length ? (
                      <div className={styles.supplierDetailBlock}>
                        <div className={styles.supplierDetailLabel}>Products sold</div>
                        <p className={styles.supplierDetailText}>
                          {row.products.slice(0, 5).map(productLine).join(' · ')}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <p className={styles.tableFoot}>
        {data?.basis || 'Ranked by net product sales attributed to each supplier.'}
        {' '}Each sale line lands in exactly one bucket, so supplier totals never double-count.
      </p>

      {loading ? <span className={styles.cardLoading} aria-hidden="true" /> : null}
    </div>
  );
}
