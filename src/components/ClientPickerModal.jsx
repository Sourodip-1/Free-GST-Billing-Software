import { useMemo, useState } from 'react';
import { Search, X, Users, Check } from 'lucide-react';

export default function ClientPickerModal({ clients, selectedClientId, onSelect, onClose }) {
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients
      .filter((c) => !q
        || String(c.name || '').toLowerCase().includes(q)
        || String(c.phone || '').toLowerCase().includes(q)
        || String(c.gstin || '').toLowerCase().includes(q)
        || String(c.address || '').toLowerCase().includes(q))
      .slice(0, 200);
  }, [clients, query]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content product-picker" role="dialog" aria-label="Pick a client from your list" onClick={(e) => e.stopPropagation()}>
        <div className="product-picker-head">
          <h3 className="section-title" style={{ margin: 0 }}>Add from clients</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="search-box" style={{ minWidth: 0, flex: 'none' }}>
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search name, phone, GSTIN or address"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search clients"
            autoFocus
          />
        </div>

        <div className="product-picker-list">
          {list.length === 0 && (
            <p className="text-muted" style={{ textAlign: 'center', padding: '1.5rem 0', margin: 0 }}>
              {clients.length === 0 ? 'No saved clients yet.' : 'No client matches.'}
            </p>
          )}
          {list.map((c) => {
            const active = selectedClientId && c.id === selectedClientId;
            return (
              <button
                key={c.id || c.name}
                type="button"
                className="product-picker-row"
                onClick={() => {
                  onSelect(c);
                  onClose();
                }}
              >
                <span className="product-picker-icon"><Users size={16} /></span>
                <span className="product-picker-main">
                  <span className="product-picker-name">{c.name}</span>
                  <span className="product-picker-meta">
                    {[c.phone, c.gstin, c.state].filter(Boolean).join(' · ') || c.address || 'Saved client'}
                  </span>
                </span>
                {active && (
                  <span className="product-picker-add is-added" aria-label="Selected">
                    <Check size={14} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="product-picker-foot">
          <span className="text-muted" style={{ fontSize: '0.8rem' }}>Tap a client to fill Billed To</span>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
