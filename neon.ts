import { neon } from '@neondatabase/serverless';
import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;
const NEON_STORAGE_BUCKET = process.env.NEON_STORAGE_BUCKET;
const NEON_STORAGE_URL = process.env.NEON_STORAGE_URL;

let db: neon | null = null;
let pool: Pool | null = null;

export const getDb = () => {
  if (!DATABASE_URL) throw new Error('DATABASE_URL not set');
  if (!db) db = neon(DATABASE_URL);
  return db;
};

export const getPool = () => {
  if (!DATABASE_URL) throw new Error('DATABASE_URL not set');
  if (!pool) pool = new Pool({ connectionString: DATABASE_URL });
  return pool;
};

export const getStorageBucket = () => NEON_STORAGE_BUCKET || 'free-gst-billing-invoices';
export const getStorageUrl = () => NEON_STORAGE_URL;

export const isNeonConfigured = () => !!(DATABASE_URL || NEON_STORAGE_URL);

export const schema = {
  createTables: `
    CREATE TABLE IF NOT EXISTS bills (
      id TEXT PRIMARY KEY,
      invoice_number TEXT NOT NULL,
      invoice_date DATE NOT NULL,
      total_amount NUMERIC(15,2) NOT NULL,
      profile_id TEXT NOT NULL,
      data JSONB,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_bills_invoice_number ON bills(invoice_number);
    CREATE INDEX IF NOT EXISTS idx_bills_invoice_date ON bills(invoice_date);
    CREATE INDEX IF NOT EXISTS idx_bills_profile_id ON bills(profile_id);

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      gstin TEXT,
      email TEXT,
      phone TEXT,
      address TEXT,
      opening_balance NUMERIC(15,2),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name);
    CREATE INDEX IF NOT EXISTS idx_clients_gstin ON clients(gstin);

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      hsn_code TEXT,
      unit TEXT,
      price NUMERIC(15,2),
      tax_rate NUMERIC(5,2) DEFAULT 0,
      stock NUMERIC(15,3) DEFAULT 0,
      profile_id TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    CREATE INDEX IF NOT EXISTS idx_products_hsn_code ON products(hsn_code);

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      business_name TEXT NOT NULL,
      gstin TEXT UNIQUE,
      address TEXT,
      state TEXT,
      email TEXT,
      phone TEXT,
      bank_name TEXT,
      account_number TEXT,
      ifsc TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      amount NUMERIC(15,2) NOT NULL,
      date DATE NOT NULL,
      category TEXT,
      profile_id TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
    CREATE INDEX IF NOT EXISTS idx_expenses_profile_id ON expenses(profile_id);

    CREATE TABLE IF NOT EXISTS backup_metadata (
      id TEXT PRIMARY KEY,
      backup_date DATE NOT NULL,
      bill_count INTEGER DEFAULT 0,
      profile JSONB,
      clients_count INTEGER DEFAULT 0,
      products_count INTEGER DEFAULT 0,
      data_size_bytes BIGINT,
      neon_object_path TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_backup_date ON backup_metadata(backup_date);

    CREATE TABLE IF NOT EXISTS sync_state (
      key TEXT PRIMARY KEY,
      value JSONB,
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `,
  migrations: `
    CREATE TABLE IF NOT EXISTS invoices_backup (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      synced BOOLEAN DEFAULT FALSE,
      last_sync_attempt TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_invoices_backup_synced ON invoices_backup(synced);
  `
};

export async function initDatabase() {
  const pool = getPool();
  try {
    await pool.query(schema.createTables);
    console.log('[Neon] Database tables created');
    return true;
  } catch (error) {
    console.error('[Neon] Database init failed:', error);
    return false;
  }
}

export async function runMigrations() {
  const pool = getPool();
  try {
    await pool.query(schema.migrations);
    console.log('[Neon] Database migrations completed');
    return true;
  } catch (error) {
    console.error('[Neon] Migrations failed:', error);
    return false;
  }
}