import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { rollupDot } from '../utils/attention';

const PRIMARY_IDS = ['dashboard', 'new', 'clients', 'reports'];

export function NavDot({ dot }) {
  if (!dot) return null;
  return (
    <span
      className={`nav-dot${dot.count ? ' nav-dot-count' : ''}`}
      role="img"
      aria-label={dot.text}
      title={dot.text}
      data-count={dot.count ? (dot.count > 99 ? '99+' : String(dot.count)) : undefined}
    />
  );
}

export default function SidebarMenu({ items, currentView, onPick, dots = {}, rail = false }) {
  const [moreOpen, setMoreOpen] = useState(false);

  const renderBtn = (item) => {
    const Icon = item.icon;
    return (
      <div key={item.id} data-nav-item={item.id} className="nav-row">
        <button
          type="button"
          className={`nav-btn ${currentView === item.id ? 'nav-btn-active' : ''}`}
          aria-current={currentView === item.id ? 'page' : undefined}
          title={dots[item.id]?.text ? `${item.label}: ${dots[item.id].text}` : item.label}
          onClick={() => onPick(item)}
        >
          <Icon size={18} /> <span>{item.label}</span>
          <NavDot dot={dots[item.id]} />
        </button>
      </div>
    );
  };

  if (rail) {
    return <div className="nav-groups">{items.map(renderBtn)}</div>;
  }

  const primarySet = new Set(PRIMARY_IDS);
  const primaryItems = PRIMARY_IDS.map((id) => items.find((i) => i.id === id)).filter(Boolean);
  const secondaryItems = items.filter((i) => !primarySet.has(i.id));
  const activeSecondary = !moreOpen ? secondaryItems.find((i) => i.id === currentView) : null;
  const hiddenSecondaryIds = secondaryItems
    .filter((i) => i.id !== activeSecondary?.id)
    .map((i) => i.id);
  const moreDot = !moreOpen ? rollupDot(hiddenSecondaryIds, dots) : null;

  return (
    <div className="nav-groups">
      <div className="nav-group-items">
        {primaryItems.map(renderBtn)}
        {activeSecondary && renderBtn(activeSecondary)}
      </div>

      {secondaryItems.length > 0 && (
        <div className={`nav-group${!moreOpen ? ' nav-group-shut' : ''}${moreDot ? ' nav-group-has-dot' : ''}`}>
          <div className="nav-group-head">
            <button
              type="button"
              className="nav-group-btn"
              data-keep-open
              aria-expanded={moreOpen}
              aria-controls="nav-group-more"
              title={`${moreOpen ? 'Hide' : 'Show'} more options${moreDot ? ` - ${moreDot.text}` : ''}`}
              onClick={() => setMoreOpen((v) => !v)}
            >
              <span className="nav-group-label">{moreOpen ? 'Less' : 'More'}</span>
              <NavDot dot={moreDot} />
              <ChevronDown size={14} className={`nav-group-chevron${!moreOpen ? ' closed' : ''}`} aria-hidden="true" />
            </button>
          </div>
          {moreOpen && (
            <div id="nav-group-more" className="nav-group-items">
              {secondaryItems.map(renderBtn)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
