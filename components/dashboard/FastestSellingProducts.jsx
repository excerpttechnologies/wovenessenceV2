'use client';

import { useMemo, useState } from 'react';
import styles from './dashboard.module.css';
import BarcodeSvg from '@/components/BarcodeSvg';
import { EmptyState, SectionHead } from './ui';
import { count, inr, units } from './format';

const SORTS = {
  velocity: (a, b) => num(b.velocity) - num(a.velocity)
    || num(b.revenue) - num(a.revenue)
    || num(b.units) - num(a.units)
    || String(a.name).localeCompare(String(b.name)),
  quantity: (a, b) => num(b.units) - num(a.units)
    || num(b.velocity) - num(a.velocity)
    || String(a.name).localeCompare(String(b.name)),
  revenue: (a, b) => num(b.revenue) - num(a.revenue)
    || num(b.velocity) - num(a.velocity)
    || String(a.name).localeCompare(String(b.name)),
  frequency: (a, b) => num(b.transactions) - num(a.transactions)
    || num(b.velocity) - num(a.velocity)
    || String(a.name).localeCompare(String(b.name)),
};

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function supplierText(row) {
  if (row.latestSupplier?.supplierName) return row.latestSupplier.supplierName;
  if (!row.supplierNotIdentified && row.supplierName) return row.supplierName;
  return 'Supplier Not Identified';
}

export default function FastestSellingProducts({ data, loading, onOpenProduct }) {
  const [sort, setSort] = useState('velocity');
  const options = data?.sortOptions || [];
  const rows = useMemo(() => {
    const comparator = SORTS[sort] || SORTS.velocity;
    return [...(data?.rows || [])].sort(comparator);
  }, [data, sort]);

  return (
    <div className={`${styles.card} ${styles.sellingCard}`}>
      <SectionHead
        title="Fastest selling products"
        subtitle="Net units sold per day after returns · pieces and metres stay separate rows"
        badge={data ? `${count(data.productCount)} items` : 'Reading'}
      />

      <div className={styles.sellingToolbar}>
        <span className={styles.sellingHint}>
          {data
            ? `${count(data.rows?.length || 0)} ranked · ${count(data.days)} calendar days`
            : 'Waiting for the sales records'}
        </span>
        <label className={styles.sortField}>
          Rank by
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Rank fastest selling products by"
          >
            {(options.length ? options : [{ key: 'velocity', label: 'Fastest Selling' }]).map((option) => (
              <option key={option.key} value={option.key}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No product sales in this selection"
          message="Only resolved item lines are ranked. Unmapped line value stays in the uncategorised total."
          icon="package"
        />
      ) : (
        <div className={styles.tableWrap}>
          <table className={`${styles.productTable} ${styles.sellingTable}`}>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Product</th>
                <th scope="col">Barcode</th>
                <th scope="col">Category</th>
                <th scope="col" className={styles.supplierCol}>Supplier</th>
                <th scope="col" className={styles.num}>Net qty</th>
                <th scope="col" className={styles.num}>Orders</th>
                <th scope="col" className={styles.num}>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const supplier = supplierText(row);
                const unidentified = supplier === 'Supplier Not Identified';
                return (
                  <tr
                    key={row.key}
                    className={styles.clickableRow}
                    onClick={() => onOpenProduct?.(row.key)}
                  >
                    <td>
                      <span className={`${styles.rank} ${index === 0 ? styles.rankFirst : ''}`}>
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.productCellButton}
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenProduct?.(row.key);
                        }}
                        title={`Open ${row.name}`}
                      >
                        <span className={styles.productName}>
                          <span className={styles.productCode}>{row.name}</span>
                          <span className={styles.productLong}>
                            {row.code || 'No item code'}
                            <span className={styles.uomPill}>{row.uom || 'UOM n/a'}</span>
                          </span>
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className={styles.barcodeCell}>
                        {row.barcode ? (
                          <>
                            <span className={styles.rowBarcode} aria-hidden="true">
                              <BarcodeSvg
                                value={row.barcode}
                                height={20}
                                width={1}
                                quietZone={4}
                                preserveAspectRatio="none"
                              />
                            </span>
                            <span className={styles.rowBarcodeValue}>{row.barcode}</span>
                          </>
                        ) : (
                          <span className={styles.velocitySub}>Not recorded</span>
                        )}
                      </span>
                    </td>
                    <td>
                      <span className={styles.categoryPill} title={row.category}>{row.category}</span>
                    </td>
                    <td className={styles.supplierCol}>
                      {unidentified ? (
                        <span className={styles.unidentifiedText}>Supplier Not Identified</span>
                      ) : (
                        <span className={styles.supplierCell}>
                          <span className={styles.supplierCellName} title={supplier}>
                            {supplier}
                            {row.latestSupplier?.supplierId ? (
                              <em className={styles.latestTag}>Latest</em>
                            ) : null}
                          </span>
                          <span className={styles.supplierCellCode}>
                            {row.latestSupplier?.supplierCode
                              ? `Code ${row.latestSupplier.supplierCode} · latest purchase`
                              : row.latestSupplier?.latestPurchaseDate
                                ? 'Latest purchase date on record'
                                : 'Latest purchase on record'}
                          </span>
                        </span>
                      )}
                    </td>
                    <td className={styles.num}>
                      <span className={styles.velocityCell}>{units(row.units, row.uom)}</span>
                      <span className={styles.velocitySub}>
                        {count(row.velocity, row.velocity % 1 === 0 ? 0 : 2)}/day
                        {row.returnedUnits ? ` · ${count(row.returnedUnits)} returned` : ''}
                      </span>
                    </td>
                    <td className={styles.num}>
                      <span className={styles.velocityCell}>{count(row.transactions)}</span>
                      <span className={styles.velocitySub}>
                        {count(row.frequency, 2)}/day
                      </span>
                    </td>
                    <td className={styles.num}>
                      <span className={styles.moneyCell}>{inr(row.revenue)}</span>
                      <span className={styles.velocitySub}>
                        {row.barcodeUnitCount
                          ? `${count(row.barcodeUnitCount)} sold barcode${row.barcodeUnitCount === 1 ? '' : 's'}`
                          : 'No barcode recorded'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className={styles.tableFoot}>
        {data?.basis || 'Net units sold per day after returns. Pieces and metres are ranked separately.'}
        {' '}Select a product for its barcode, supplier traceability and sales history.
      </p>

      {loading ? <span className={styles.cardLoading} aria-hidden="true" /> : null}
    </div>
  );
}
