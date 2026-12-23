import Icon from './Icon';

export default function StoreBarcodeEntry({
  barcode, onChange, onScan, disabled = false, children,
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex min-w-[260px] flex-1 flex-col gap-1">
        <span className="field-label">Barcode</span>
        <input
          className="f-input"
          placeholder="Enter a barcode or item code"
          value={barcode}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onScan(); } }}
        />
      </label>
      <button type="button" className="btn btn-dark" onClick={onScan} disabled={disabled}>
        <Icon name="barcode" size={14} /> Add Item
      </button>
      {children}
    </div>
  );
}
