import { useEffect, useState } from 'react';

export default function AppFooter() {
  const [version, setVersion] = useState('');
  useEffect(() => {
    let live = true;
    fetch('/api/version').then((r) => r.json()).then((d) => { if (live && d?.current) setVersion(d.current); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return (
    <footer style={{
      marginTop: 'auto', paddingTop: '1.5rem',
      textAlign: 'center', fontSize: '0.72rem', color: 'var(--text-muted)',
    }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', justifyContent: 'center',
        padding: '0.25rem 0.65rem', borderRadius: 6, background: 'var(--card-bg)', border: '1px solid var(--border)',
      }}>
        <span>GST Billing{version ? ` v${version}` : ''}</span>
      </span>
    </footer>
  );
}
