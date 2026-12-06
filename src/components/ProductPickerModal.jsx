import { useMemo, useState } from 'react';
import { Search, X, Plus, Check, Package } from 'lucide-react';
import { formatCurrency, trackedStock } from '../utils';

// Browse the Products list while billing: search, then tap + to put a product
// on the invoice (tap again to add 1 more to its quantity). The invoice keeps
// every product link, price level, stock and batch rule - `onAdd` is the same
// path a scanned barcode takes (InvoiceGenerator addProductToInvoice).
export default function ProductPickerModal({ products, currency, priceOf, onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState({});

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = products.filter((p) => !q
      || String(p.name || '').toLowerCase().includes(q)
      || String(p.hsn || '').toLowerCase().includes(q)
      || String(p.category || '').toLowerCase().includes(q));
    return rows.slice(0, 200);
  }, [products, query]);

  const total = Object.values(added).reduce((s, n) => s + n, 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content product-picker" role="dialog" aria-label="Add products from your list" onClick={(e) => e.stopPropagation()}>
        <div className="product-picker-head">
          <h3 className="section-title" style={{ margin: 0 }}>Add from products</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="search-box" style={{ minWidth: 0, flex: 'none' }}>
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search name, HSN or category"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search products"
            autoFocus
          />
        </div>

        <div className="product-picker-list">
          {list.length === 0 && (
            <p className="text-muted" style={{ textAlign: 'center', padding: '1.5rem 0', margin: 0 }}>
              {products.length === 0 ? 'No products yet. Add some in Products first.' : 'No product matches.'}
            </p>
          )}
          {list.map((p) => {
            const stock = trackedStock(p);
            const n = added[p.id] || 0;
            return (
              <button key={p.id} type="button" className="product-picker-row" onClick={() => {
                onAdd(p);
                setAdded((a) => ({ ...a, [p.id]: (a[p.id] || 0) + 1 }));
              }}>
                <span className="product-picker-icon"><Package size={16} /></span>
                <span className="product-picker-main">
                  <span className="product-picker-name">{p.name}</span>
                  <span className="product-picker-meta">
                    {[p.hsn && `HSN ${p.hsn}`, stock !== null && `Stock ${stock}`].filter(Boolean).join(' · ') || ' '}
                  </span>
                </span>
                <span className="product-picker-price">{formatCurrency(priceOf(p), currency || 'INR')}</span>
                <span className={`product-picker-add${n ? ' is-added' : ''}`} aria-label={n ? `${n} added` : 'Add'}>
                  {n ? <><Check size={14} /> {n}</> : <Plus size={16} />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="product-picker-foot">
          <span className="text-muted" style={{ fontSize: '0.8rem' }}>{total ? `${total} added to the invoice` : 'Tap a product to add it'}</span>
          <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
