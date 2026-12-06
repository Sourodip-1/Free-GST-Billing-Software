import { useState, useEffect, useRef } from 'react';

export function FloatingActionDock({
  primaryAction,
  items = [],
  scrollHide = false,
  position = 'center',
  centerPrimary = false,
  className = '',
  dockClassName = '',
}) {
  const [isVisible, setIsVisible] = useState(true);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    if (!scrollHide) return undefined;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY > lastScrollYRef.current + 10 && currentScrollY > 60) {
        setIsVisible(false);
      } else if (currentScrollY < lastScrollYRef.current - 10) {
        setIsVisible(true);
      }
      lastScrollYRef.current = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [scrollHide]);

  const renderItem = (item) => (
    <button
      key={item.id}
      type="button"
      onClick={item.onClick}
      aria-label={item.label}
      aria-current={item.active ? 'page' : undefined}
      title={item.label}
      className={`kilo-dock-item${item.active ? ' is-active' : ''}`}
    >
      <span className="kilo-dock-item-icon">{item.icon}</span>
      {item.badge !== undefined && item.badge !== null && item.badge !== 0 && (
        <span className="kilo-dock-badge">{item.badge}</span>
      )}
      <span className="kilo-dock-tooltip">{item.label}</span>
    </button>
  );

  const renderPrimary = () => {
    if (!primaryAction) return null;
    return (
      <div className={centerPrimary ? 'kilo-dock-center-slot' : 'kilo-dock-primary-wrap'}>
        <button
          type="button"
          onClick={primaryAction.onClick}
          aria-label={primaryAction.label}
          aria-expanded={primaryAction.expanded}
          title={primaryAction.label}
          className={`kilo-dock-fab${primaryAction.expanded ? ' is-open' : ''}${centerPrimary ? ' is-center' : ''}`}
        >
          <span className="kilo-dock-fab-icon">{primaryAction.icon}</span>
          {!centerPrimary && primaryAction.label && (
            <span className="kilo-dock-fab-label">{primaryAction.label}</span>
          )}
          <span className="kilo-dock-tooltip">{primaryAction.label}</span>
        </button>
      </div>
    );
  };

  const mid = Math.ceil(items.length / 2);
  const leftItems = centerPrimary ? items.slice(0, mid) : items;
  const rightItems = centerPrimary ? items.slice(mid) : [];

  return (
    <div
      style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
      className={`kilo-dock-wrap pos-${position}${!isVisible ? ' is-hidden' : ''}${className ? ` ${className}` : ''}`}
    >
      <div className={`kilo-dock${dockClassName ? ` ${dockClassName}` : ''}`}>
        <div className="kilo-dock-items">
          {leftItems.map(renderItem)}
        </div>
        {centerPrimary && renderPrimary()}
        {centerPrimary && rightItems.length > 0 && (
          <div className="kilo-dock-items">
            {rightItems.map(renderItem)}
          </div>
        )}
        {!centerPrimary && renderPrimary()}
      </div>
    </div>
  );
}
