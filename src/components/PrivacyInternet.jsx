// v1.10.83 - Settings → Privacy & internet. Asked for: "people want to be
// sure this is safe... how can we show them we are not tracking any data, or
// that they can turn the internet off". Every row here must match the code and
// docs-site/pages/security.mjs (#what-it-connects-to); change them together.
import { WifiOff, ShieldCheck } from 'lucide-react';
import { useOfflineMode } from '../utils/offlineMode';
import { docsLink } from '../utils';

const USES = [
  ['Checking for a new version', 'Automatically after launch and every 6 hours', 'Checks GitHub for the latest release version. No user data is sent.', 'Stopped'],
  ['Google Drive', 'Only when configured: on PDF save or manual Save to Drive', 'Uploads your files to your own Google Drive.', 'Automatic PDF copy stopped'],
  ['Updating the app', 'When you click Update or Check for Updates', 'Downloads the new version from GitHub.', 'Only when clicked'],
  ['Help pages, Report a problem, WhatsApp, GST portal', 'When you click them', 'Opens in your default browser.', 'Only when clicked'],
];

const cell = { padding: '0.45rem 0.6rem', borderTop: '1px solid var(--border)', verticalAlign: 'top' };

export default function PrivacyInternet() {
  const [offline, toggle] = useOfflineMode();
  return (
    <>
      <h3 className="section-title" style={{ marginBottom: '0.25rem' }}>Privacy &amp; internet</h3>
      <p className="save-note">Saves automatically.</p>
      <p className="page-subtitle" style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
        <ShieldCheck size={18} style={{ color: 'var(--success, #16a34a)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <span>Your invoices, clients, and settings stay local. There is no tracking or advertising, and internet access is only used for the items listed below.</span>
      </p>

      <label className="notice notice-info" style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', cursor: 'pointer', marginBottom: '1rem' }}>
        <input type="checkbox" checked={offline} onChange={(e) => toggle(e.target.checked)} style={{ marginTop: 4, width: 18, height: 18, flexShrink: 0 }} />
        <span>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}><WifiOff size={16} aria-hidden="true" /> Offline mode: block background connections</strong>
          <br />
          <span style={{ fontSize: '0.85rem' }}>
            {offline
              ? 'On. Background update checks and automatic Google Drive PDF uploads are disabled. Manual actions like Check for Updates still run when clicked.'
              : 'Off. Enable to prevent automatic background requests for update checks and Google Drive PDF uploads. Manual update checks still work when clicked.'}
          </span>
        </span>
      </label>

      <div className="table-wrap" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
              <th style={{ padding: '0.45rem 0.6rem' }}>What uses the internet</th>
              <th style={{ padding: '0.45rem 0.6rem' }}>When</th>
              <th style={{ padding: '0.45rem 0.6rem' }}>What it does</th>
              <th style={{ padding: '0.45rem 0.6rem' }}>Offline mode</th>
            </tr>
          </thead>
          <tbody>
            {USES.map(([what, when, does, stopped]) => (
              <tr key={what}>
                <td style={{ ...cell, fontWeight: 600 }}>{what}</td>
                <td style={cell}>{when}</td>
                <td style={cell}>{does}</td>
                <td style={cell}>{stopped}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: '0.85rem', margin: '0.75rem 0 0' }}>
        Invoicing, PDFs, printing, payments, stock, reports, GST returns, backups, and bill OCR all work offline.
      </p>

      <div style={{ marginTop: '1rem', padding: '0.75rem 0.9rem', borderRadius: 6, background: 'var(--bg-secondary)', fontSize: '0.85rem' }}>
        <strong>Verify offline behaviour:</strong> Disconnect Wi-Fi, restart the app, and create an invoice, export a PDF, or open Reports—all core features continue working.{' '}
        <a href={docsLink('security#check-yourself')} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, color: 'var(--primary)' }}>Learn more →</a>
      </div>
    </>
  );
}
