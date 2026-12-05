import fs from 'fs';
import path from 'path';
import pg from 'pg';

const { Pool } = pg;

const DEDICATED_COLLECTIONS = new Set(['profiles', 'clients', 'products', 'bills']);
const SINGLETON_FILES = new Map([
  ['profile.json', 'profile'],
  ['meta.json', 'meta'],
  ['local-prefs.json', 'local-prefs'],
  ['product-updates.json', 'product-updates'],
]);

function loadEnvFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf-8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch { /* ignore unreadable env file */ }
}

function normalizePgUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.searchParams.get('sslmode') === 'require' && !u.searchParams.has('uselibpqcompat')) {
      u.searchParams.set('uselibpqcompat', 'true');
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export function createNeonStore({ appRoot, dataDir, dirs }) {
  const isCustomDataDir = !!(process.env.FGSB_HOME || process.env.FREEGSTBILL_DATA_DIR);
  if (!isCustomDataDir && process.env.FGSB_NO_DB !== '1') {
    loadEnvFile(path.join(appRoot, '.env.local'));
    loadEnvFile(path.join(appRoot, '.env'));
  }

  const rawUrl = process.env.FGSB_NO_DB === '1' ? '' : String(process.env.DATABASE_URL || '').trim();
  const enabled = Boolean(rawUrl);

  let pool = null;
  let ready = false;
  let writeChain = Promise.resolve();

  // In-memory mirror populated from Neon on startup and kept in sync on every write/delete.
  const collections = new Map(dirs.map((d) => [d, new Map()]));
  const singletons = new Map();

  const enqueue = (fn) => {
    const p = writeChain.then(fn, fn);
    writeChain = p.catch((err) => {
      console.error('[db] write error:', err?.message || err);
    });
    return p;
  };

  const resolveFileTarget = (filePath) => {
    const rel = path.relative(dataDir, path.resolve(filePath));
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    const parts = rel.split(path.sep);
    if (parts.length === 1 && SINGLETON_FILES.has(parts[0])) {
      return { kind: 'singleton', key: SINGLETON_FILES.get(parts[0]) };
    }
    if (parts.length === 2 && collections.has(parts[0]) && parts[1].endsWith('.json')) {
      return { kind: 'record', collection: parts[0], id: parts[1].slice(0, -5) };
    }
    return null;
  };

  async function ensureSchema() {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        business_name TEXT,
        gstin TEXT,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        name TEXT,
        gstin TEXT,
        city TEXT,
        state TEXT,
        phone TEXT,
        email TEXT,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT,
        hsn TEXT,
        unit TEXT,
        rate NUMERIC,
        tax_percent NUMERIC,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS bills (
        id TEXT PRIMARY KEY,
        invoice_number TEXT,
        invoice_type TEXT,
        date TEXT,
        client_name TEXT,
        total_amount NUMERIC,
        status TEXT,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS app_documents (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (collection, id)
      );
      CREATE TABLE IF NOT EXISTS app_state (
        key TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS edit_history (
        id BIGSERIAL PRIMARY KEY,
        at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        kind TEXT NOT NULL,
        action TEXT NOT NULL,
        record_id TEXT,
        number TEXT,
        date TEXT,
        entry JSONB NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_bills_date ON bills (date);
      CREATE INDEX IF NOT EXISTS idx_bills_client ON bills (client_name);
      CREATE INDEX IF NOT EXISTS idx_app_docs_coll ON app_documents (collection);
      CREATE INDEX IF NOT EXISTS idx_edit_history_at ON edit_history (at DESC);
    `);
  }

  async function persistRecord(collection, id, data) {
    const json = JSON.stringify(data);
    if (collection === 'profiles') {
      await pool.query(
        `INSERT INTO profiles (id, business_name, gstin, data, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET business_name = EXCLUDED.business_name, gstin = EXCLUDED.gstin, data = EXCLUDED.data, updated_at = NOW()`,
        [id, data?.businessName || null, data?.gstin || null, json]
      );
    } else if (collection === 'clients') {
      await pool.query(
        `INSERT INTO clients (id, name, gstin, city, state, phone, email, data, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, gstin = EXCLUDED.gstin, city = EXCLUDED.city, state = EXCLUDED.state, phone = EXCLUDED.phone, email = EXCLUDED.email, data = EXCLUDED.data, updated_at = NOW()`,
        [id, data?.name || null, data?.gstin || null, data?.city || null, data?.state || null, data?.phone || null, data?.email || null, json]
      );
    } else if (collection === 'products') {
      const rate = Number(data?.rate);
      const tax = Number(data?.taxPercent);
      await pool.query(
        `INSERT INTO products (id, name, hsn, unit, rate, tax_percent, data, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, hsn = EXCLUDED.hsn, unit = EXCLUDED.unit, rate = EXCLUDED.rate, tax_percent = EXCLUDED.tax_percent, data = EXCLUDED.data, updated_at = NOW()`,
        [id, data?.name || null, data?.hsn || null, data?.unit || null, Number.isFinite(rate) ? rate : null, Number.isFinite(tax) ? tax : null, json]
      );
    } else if (collection === 'bills') {
      const total = Number(data?.totalAmount ?? data?.data?.totals?.total);
      await pool.query(
        `INSERT INTO bills (id, invoice_number, invoice_type, date, client_name, total_amount, status, data, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET invoice_number = EXCLUDED.invoice_number, invoice_type = EXCLUDED.invoice_type, date = EXCLUDED.date, client_name = EXCLUDED.client_name, total_amount = EXCLUDED.total_amount, status = EXCLUDED.status, data = EXCLUDED.data, updated_at = NOW()`,
        [id, data?.invoiceNumber || null, data?.invoiceType || 'tax-invoice', data?.invoiceDate || null, data?.clientName || null, Number.isFinite(total) ? total : null, data?.status || 'unpaid', json]
      );
    } else {
      await pool.query(
        `INSERT INTO app_documents (collection, id, data, updated_at)
         VALUES ($1, $2, $3::jsonb, NOW())
         ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [collection, id, json]
      );
    }
  }

  async function removeRecord(collection, id) {
    if (DEDICATED_COLLECTIONS.has(collection)) {
      await pool.query(`DELETE FROM ${collection} WHERE id = $1`, [id]);
    } else {
      await pool.query(`DELETE FROM app_documents WHERE collection = $1 AND id = $2`, [collection, id]);
    }
  }

  async function persistSingleton(key, data) {
    await pool.query(
      `INSERT INTO app_state (key, data, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [key, JSON.stringify(data)]
    );
  }

  async function loadFromDbAndSeed() {
    for (const coll of DEDICATED_COLLECTIONS) {
      const res = await pool.query(`SELECT id, data FROM ${coll}`);
      const map = collections.get(coll);
      for (const row of res.rows) map.set(row.id, row.data);
    }
    const docsRes = await pool.query(`SELECT collection, id, data FROM app_documents`);
    for (const row of docsRes.rows) {
      if (!collections.has(row.collection)) collections.set(row.collection, new Map());
      collections.get(row.collection).set(row.id, row.data);
    }
    const stateRes = await pool.query(`SELECT key, data FROM app_state`);
    for (const row of stateRes.rows) singletons.set(row.key, row.data);

    // One-time seed from existing local files if DB does not yet hold them.
    for (const [fileName, key] of SINGLETON_FILES.entries()) {
      if (singletons.has(key)) continue;
      const diskPath = path.join(dataDir, fileName);
      if (!fs.existsSync(diskPath)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(diskPath, 'utf-8'));
        singletons.set(key, parsed);
        await persistSingleton(key, parsed);
      } catch { /* ignore unreadable seed */ }
    }
    for (const dir of dirs) {
      const map = collections.get(dir);
      if (map.size > 0) continue;
      const dirPath = path.join(dataDir, dir);
      if (!fs.existsSync(dirPath)) continue;
      for (const f of fs.readdirSync(dirPath).filter((x) => x.endsWith('.json'))) {
        try {
          const parsed = JSON.parse(fs.readFileSync(path.join(dirPath, f), 'utf-8').replace(/^\uFEFF/, ''));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const id = f.slice(0, -5);
            map.set(id, parsed);
            await persistRecord(dir, id, parsed);
          }
        } catch { /* ignore damaged seed */ }
      }
    }
  }

  async function init() {
    if (!enabled) return false;
    pool = new Pool({
      connectionString: normalizePgUrl(rawUrl),
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
    });
    await ensureSchema();
    await loadFromDbAndSeed();
    ready = true;
    console.log('  [db] Connected to Neon Postgres (all app data persisted to DB)');
    return true;
  }

  return {
    get enabled() { return enabled && ready; },
    init,
    flush: () => writeChain,
    close: async () => {
      await writeChain;
      if (pool) await pool.end();
    },
    handlesPath: (filePath) => enabled && ready && resolveFileTarget(filePath) !== null,
    readAll: (dir) => {
      const map = collections.get(dir);
      return map ? [...map.values()] : [];
    },
    readFile: (filePath, fallback = null) => {
      const target = resolveFileTarget(filePath);
      if (!target) return { handled: false, value: fallback };
      if (target.kind === 'singleton') {
        return { handled: true, value: singletons.has(target.key) ? singletons.get(target.key) : fallback };
      }
      const map = collections.get(target.collection);
      return { handled: true, value: map?.has(target.id) ? map.get(target.id) : fallback };
    },
    writeFile: (filePath, data) => {
      const target = resolveFileTarget(filePath);
      if (!target) return false;
      if (target.kind === 'singleton') {
        singletons.set(target.key, data);
        enqueue(() => persistSingleton(target.key, data));
        return true;
      }
      if (!collections.has(target.collection)) collections.set(target.collection, new Map());
      collections.get(target.collection).set(target.id, data);
      enqueue(() => persistRecord(target.collection, target.id, data));
      return true;
    },
    deleteFile: (filePath) => {
      const target = resolveFileTarget(filePath);
      if (!target) return false;
      if (target.kind === 'singleton') {
        singletons.delete(target.key);
        enqueue(() => pool.query(`DELETE FROM app_state WHERE key = $1`, [target.key]));
        return true;
      }
      const map = collections.get(target.collection);
      if (map) map.delete(target.id);
      enqueue(() => removeRecord(target.collection, target.id));
      return true;
    },
    writeHistory: (entry) => {
      if (!enabled || !ready) return false;
      enqueue(() => pool.query(
        `INSERT INTO edit_history (at, kind, action, record_id, number, date, entry)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [entry.at || new Date().toISOString(), entry.kind, entry.action, entry.id || null, entry.number || null, entry.date || null, JSON.stringify(entry)]
      ));
      return true;
    },
    readHistory: async (limit = 2000) => {
      if (!enabled || !ready) return [];
      const res = await pool.query(`SELECT entry FROM edit_history ORDER BY at DESC LIMIT $1`, [limit]);
      return res.rows.map((r) => r.entry);
    },
  };
}
