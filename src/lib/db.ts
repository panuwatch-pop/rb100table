import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import seedData from '@/data/tables_seed.json';

function resolveDataDir(): string {
  if (process.env.DATA_DIR) {
    return process.env.DATA_DIR;
  }
  const cwd = process.cwd();
  // If running from inside .next/standalone, resolve to the actual project root
  if (cwd.includes(path.join('.next', 'standalone')) || cwd.endsWith('standalone')) {
    const projectRoot = path.resolve(cwd, '..', '..');
    return path.join(projectRoot, 'data');
  }
  return path.join(cwd, 'data');
}

const DATA_DIR = resolveDataDir();
if (!fs.existsSync(/*turbopackIgnore: true*/ DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function getDbPath(): string {
  return process.env.DATABASE_PATH || path.join(DATA_DIR, 'reunion.db');
}

const DB_PATH = getDbPath();

// Password hashing helper using Node.js crypto
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(keyBuffer, derivedKey);
}

// Global DB instance for Next.js hot-reloading
let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    initSchema(dbInstance);
  }
  return dbInstance;
}

function initSchema(db: DatabaseSync) {
  // Create tables schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_number INTEGER UNIQUE NOT NULL,
      row_label TEXT NOT NULL,
      col_index REAL NOT NULL,
      x_px REAL NOT NULL,
      y_px REAL NOT NULL,
      x_percent REAL NOT NULL,
      y_percent REAL NOT NULL,
      price INTEGER NOT NULL DEFAULT 3000,
      deposit_amount INTEGER NOT NULL DEFAULT 1000,
      capacity INTEGER NOT NULL DEFAULT 10,
      status TEXT NOT NULL DEFAULT 'AVAILABLE',
      zone TEXT NOT NULL DEFAULT 'NORMAL',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id INTEGER NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      booker_name TEXT NOT NULL,
      booker_phone TEXT NOT NULL,
      booker_batch TEXT,
      note TEXT,
      total_price INTEGER NOT NULL,
      deposit_required INTEGER NOT NULL,
      deposit_paid INTEGER NOT NULL DEFAULT 0,
      remaining_balance INTEGER NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      slip_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shirt_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price INTEGER NOT NULL DEFAULT 350,
      image_front TEXT,
      image_back TEXT,
      sizes_json TEXT NOT NULL DEFAULT '["M","L","XL","2XL","3XL","4XL","5XL"]',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shirt_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_batch TEXT,
      delivery_type TEXT NOT NULL DEFAULT 'pickup',
      delivery_address TEXT,
      shipping_fee INTEGER NOT NULL DEFAULT 0,
      items_json TEXT NOT NULL,
      total_quantity INTEGER NOT NULL DEFAULT 1,
      total_price INTEGER NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      slip_url TEXT,
      order_status TEXT NOT NULL DEFAULT 'pending',
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cup_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price INTEGER NOT NULL DEFAULT 300,
      image_front TEXT,
      image_back TEXT,
      variants_json TEXT NOT NULL DEFAULT '["มาตรฐาน"]',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cup_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_batch TEXT,
      delivery_type TEXT NOT NULL DEFAULT 'pickup',
      delivery_address TEXT,
      shipping_fee INTEGER NOT NULL DEFAULT 0,
      items_json TEXT NOT NULL,
      total_quantity INTEGER NOT NULL DEFAULT 1,
      total_price INTEGER NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      slip_url TEXT,
      order_status TEXT NOT NULL DEFAULT 'pending',
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Check if tables need seeding
  const countRow = db.prepare('SELECT COUNT(*) as count FROM tables').get() as { count: number };
  if (countRow.count === 0) {
    const insertTable = db.prepare(`
      INSERT INTO tables (
        table_number, row_label, col_index, x_px, y_px, x_percent, y_percent,
        price, deposit_amount, capacity, status, zone, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date().toISOString();
    for (const t of seedData) {
      insertTable.run(
        t.table_number,
        t.row_label,
        t.col_index,
        t.x_px,
        t.y_px,
        t.x_percent,
        t.y_percent,
        t.price,
        t.deposit_amount,
        t.capacity,
        t.status,
        t.zone,
        now
      );
    }
  }

  // Check if admin user exists and ensure password is updated to 'RB@100'
  const adminUser = db.prepare('SELECT * FROM admin_users WHERE username = ?').get('admin') as any;
  const adminPasswordHash = hashPassword('RB@100');

  if (!adminUser) {
    const insertAdmin = db.prepare(`
      INSERT INTO admin_users (username, password_hash, display_name, role, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertAdmin.run('admin', adminPasswordHash, 'ผู้ดูแลระบบ (Admin)', 'admin', new Date().toISOString());
  } else {
    // Automatically update existing admin user password to RB@100
    db.prepare('UPDATE admin_users SET password_hash = ? WHERE username = ?').run(adminPasswordHash, 'admin');
  }

  // Seed default settings if missing
  const defaultSettings: Record<string, string> = {
    event_title: 'งานเลี้ยงรุ่นคืนสู่เหย้า ประจำปี',
    event_subtitle: 'ผังโต๊ะและการจองโต๊ะเข้าร่วมงาน',
    table_default_price: '3000',
    table_default_deposit: '1000',
    early_bird_table_price: '7000',
    shirt_shipping_fee: '50',
    cup_shipping_fee: '50',
    promptpay_number: '3101500616030',
    promptpay_name: 'นาย ศุภชัย พร้อมจิตต์',
    promptpay_bank: 'ธนาคารกรุงไทย',
    promptpay_qr_image: '/krungthai_qr.jpg',
    line_channel_access_token: '',
    line_group_id: '',
    line_notify_enabled: 'false'
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }

  // Seed default shirt types if missing
  const shirtCountRow = db.prepare('SELECT COUNT(*) as count FROM shirt_types').get() as { count: number };
  if (shirtCountRow.count === 0) {
    const insertShirt = db.prepare(`
      INSERT INTO shirt_types (name, description, price, image_front, image_back, sizes_json, is_active, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    insertShirt.run(
      'เสื้อโปโล สำหรับงาน 2 มีนาคม 2570 (Polo Premium)',
      'ผ้า Dry-Tech เนื้อนุ่ม ทรงสวย ปักตราโรงเรียนด้านหน้า สกรีนลายเสื้อสำหรับงาน 2 มีนาคม 2570 ใส่สบาย ไม่ร้อน',
      300,
      '/shirts/polo_front.jpg',
      '/shirts/polo_back.jpg',
      JSON.stringify(['M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']),
      1,
      1,
      now
    );
    insertShirt.run(
      'เสื้อยืดคอกลม สำหรับงาน 2 มีนาคม 2570 (T-Shirt Classic)',
      'ผ้า Cotton 100% Comb 32 สกรีนลายเสื้อสำหรับงาน 2 มีนาคม 2570 ผ้านุ่มใส่สบาย ระบายเหงื่อได้ดีเยี่ยม',
      300,
      '/shirts/tshirt_front.jpg',
      '/shirts/tshirt_back.jpg',
      JSON.stringify(['M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']),
      1,
      2,
      now
    );
  } else {
    // Seamless migration: update default 100 ปี names to 2 มีนาคม 2570 if still using old default names
    try {
      db.prepare(`
        UPDATE shirt_types 
        SET name = 'เสื้อโปโล สำหรับงาน 2 มีนาคม 2570 (Polo Premium)',
            description = 'ผ้า Dry-Tech เนื้อนุ่ม ทรงสวย ปักตราโรงเรียนด้านหน้า สกรีนลายเสื้อสำหรับงาน 2 มีนาคม 2570 ใส่สบาย ไม่ร้อน'
        WHERE id = 1 AND name LIKE '%100 ปี%'
      `).run();
      db.prepare(`
        UPDATE shirt_types 
        SET name = 'เสื้อยืดคอกลม สำหรับงาน 2 มีนาคม 2570 (T-Shirt Classic)',
            description = 'ผ้า Cotton 100% Comb 32 สกรีนลายเสื้อสำหรับงาน 2 มีนาคม 2570 ผ้านุ่มใส่สบาย ระบายเหงื่อได้ดีเยี่ยม'
        WHERE id = 2 AND name LIKE '%100 ปี%'
      `).run();
    } catch (migErr) {
      console.warn('Migration shirt_types warning:', migErr);
    }
  }

  // Seed default cup types if missing
  const cupCountRow = db.prepare('SELECT COUNT(*) as count FROM cup_types').get() as { count: number };
  if (cupCountRow.count === 0) {
    const insertCup = db.prepare(`
      INSERT INTO cup_types (name, description, price, image_front, image_back, variants_json, is_active, sort_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = new Date().toISOString();
    insertCup.run(
      'แก้วเก็บความเย็น สำหรับงาน 2 มีนาคม 2570',
      'แก้วสแตนเลสเก็บอุณหภูมิ สกรีนลายที่ระลึกงาน 2 มีนาคม 2570 แข็งแรง ทนทาน เก็บความเย็นได้ยาวนาน',
      300,
      '/cup_front.svg',
      '/cup_back.svg',
      JSON.stringify(['มาตรฐาน']),
      1,
      1,
      now
    );
  }
}

// Data types
export interface TableItem {
  id: number;
  table_number: number;
  row_label: string;
  col_index: number;
  x_px: number;
  y_px: number;
  x_percent: number;
  y_percent: number;
  price: number;
  deposit_amount: number;
  capacity: number;
  status: 'AVAILABLE' | 'RESERVED' | 'PAID' | 'LOCKED';
  zone: string;
  updated_at: string;
  // Joined reservation details if reserved
  reservation_id?: number | null;
  booker_name?: string | null;
  booker_phone?: string | null;
  booker_batch?: string | null;
  note?: string | null;
  payment_status?: 'unpaid' | 'deposit_paid' | 'fully_paid' | null;
  deposit_paid?: number | null;
  remaining_balance?: number | null;
  slip_url?: string | null;
  created_at?: string | null;
}

export interface ReservationItem {
  id: number;
  table_id: number;
  table_number: number;
  booker_name: string;
  booker_phone: string;
  booker_batch: string | null;
  note: string | null;
  total_price: number;
  deposit_required: number;
  deposit_paid: number;
  remaining_balance: number;
  payment_status: 'unpaid' | 'deposit_paid' | 'fully_paid';
  slip_url: string | null;
  created_at: string;
  updated_at: string;
}

export function getAllTables(): TableItem[] {
  const db = getDb();
  const query = `
    SELECT 
      t.*,
      r.id AS reservation_id,
      r.booker_name,
      r.booker_phone,
      r.booker_batch,
      r.note,
      r.payment_status,
      r.deposit_paid,
      r.remaining_balance,
      r.slip_url,
      r.created_at
    FROM tables t
    LEFT JOIN reservations r ON t.id = r.table_id
    ORDER BY t.table_number ASC
  `;
  return db.prepare(query).all() as unknown as TableItem[];
}

export function getTableByNumber(tableNumber: number): TableItem | null {
  const db = getDb();
  const query = `
    SELECT 
      t.*,
      r.id AS reservation_id,
      r.booker_name,
      r.booker_phone,
      r.booker_batch,
      r.note,
      r.payment_status,
      r.deposit_paid,
      r.remaining_balance,
      r.slip_url,
      r.created_at
    FROM tables t
    LEFT JOIN reservations r ON t.id = r.table_id
    WHERE t.table_number = ?
  `;
  const result = db.prepare(query).get(tableNumber);
  return (result as unknown as TableItem) || null;
}

export function createReservation(data: {
  table_number: number;
  booker_name: string;
  booker_phone: string;
  booker_batch?: string;
  note?: string;
  payment_status?: 'unpaid' | 'deposit_paid' | 'fully_paid';
  deposit_amount?: number;
  deposit_paid?: number;
  remaining_balance?: number;
  slip_url?: string;
  custom_price?: number;
}) {
  const db = getDb();
  const table = getTableByNumber(data.table_number);
  if (!table) {
    throw new Error(`ไม่พบโต๊ะหมายเลข ${data.table_number}`);
  }
  if (table.status !== 'AVAILABLE') {
    throw new Error(`โต๊ะหมายเลข ${data.table_number} ถูกจองแล้วหรือไม่อยู่ในสถานะเปิดจอง`);
  }

  const now = new Date().toISOString();
  const paymentStatus = data.payment_status || 'unpaid';
  const totalPrice = (data.custom_price && data.custom_price > 0) ? data.custom_price : table.price;
  
  // Customizable deposit amount: use provided deposit_amount if specified and > 0
  const depositRequired = (data.deposit_amount !== undefined && data.deposit_amount > 0)
    ? Math.min(data.deposit_amount, totalPrice)
    : Math.min(table.deposit_amount, totalPrice);
  
  let depositPaid = data.deposit_paid || 0;
  let remainingBalance = totalPrice - depositPaid;

  if (paymentStatus === 'deposit_paid' && depositPaid === 0) {
    depositPaid = depositRequired;
    remainingBalance = totalPrice - depositPaid;
  } else if (paymentStatus === 'fully_paid') {
    depositPaid = totalPrice;
    remainingBalance = 0;
  }

  // Determine table status
  let newTableStatus: 'RESERVED' | 'PAID' = 'RESERVED';
  if (paymentStatus === 'fully_paid') {
    newTableStatus = 'PAID';
  }

  // Use a transaction
  db.exec('BEGIN TRANSACTION');
  try {
    const insertRes = db.prepare(`
      INSERT INTO reservations (
        table_id, booker_name, booker_phone, booker_batch, note,
        total_price, deposit_required, deposit_paid, remaining_balance,
        payment_status, slip_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertRes.run(
      table.id,
      data.booker_name,
      data.booker_phone,
      data.booker_batch || null,
      data.note || null,
      totalPrice,
      depositRequired,
      depositPaid,
      remainingBalance,
      paymentStatus,
      data.slip_url || null,
      now,
      now
    );

    if (data.custom_price && data.custom_price > 0 && data.custom_price !== table.price) {
      db.prepare('UPDATE tables SET price = ?, updated_at = ? WHERE id = ?').run(totalPrice, now, table.id);
    }

    const updateTable = db.prepare(`
      UPDATE tables SET status = ?, updated_at = ? WHERE id = ?
    `);
    updateTable.run(newTableStatus, now, table.id);

    // Log activity
    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('RESERVATION_CREATED', `จองโต๊ะหมายเลข ${data.table_number} โดยคุณ ${data.booker_name} (${data.booker_phone})`, now);

    db.exec('COMMIT');
    return getTableByNumber(data.table_number);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function updatePaymentStatus(
  tableNumber: number,
  paymentStatus: 'unpaid' | 'deposit_paid' | 'fully_paid',
  options?: { depositPaid?: number; remainingBalance?: number; slipUrl?: string }
) {
  const db = getDb();
  const table = getTableByNumber(tableNumber);
  if (!table || !table.reservation_id) {
    throw new Error(`ไม่พบข้อมูลการจองของโต๊ะหมายเลข ${tableNumber}`);
  }

  const now = new Date().toISOString();
  let depositPaid = options?.depositPaid ?? table.deposit_paid ?? 0;
  let remaining = options?.remainingBalance ?? table.remaining_balance ?? table.price;

  if (paymentStatus === 'deposit_paid') {
    depositPaid = options?.depositPaid ?? table.deposit_amount;
    remaining = table.price - depositPaid;
  } else if (paymentStatus === 'fully_paid') {
    depositPaid = table.price;
    remaining = 0;
  } else if (paymentStatus === 'unpaid') {
    depositPaid = 0;
    remaining = table.price;
  }

  const tableStatus = paymentStatus === 'fully_paid' ? 'PAID' : 'RESERVED';

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`
      UPDATE reservations SET
        payment_status = ?,
        deposit_paid = ?,
        remaining_balance = ?,
        slip_url = COALESCE(?, slip_url),
        updated_at = ?
      WHERE id = ?
    `).run(paymentStatus, depositPaid, remaining, options?.slipUrl || null, now, table.reservation_id);

    db.prepare(`
      UPDATE tables SET status = ?, updated_at = ? WHERE id = ?
    `).run(tableStatus, now, table.id);

    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('PAYMENT_UPDATED', `อัปเดตสถานะชำระเงินโต๊ะ ${tableNumber} เป็น ${paymentStatus}`, now);

    db.exec('COMMIT');
    return getTableByNumber(tableNumber);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function updateReservation(
  reservationId: number,
  data: {
    booker_name?: string;
    booker_phone?: string;
    booker_batch?: string;
    note?: string;
    target_table_number?: number;
  }
) {
  const db = getDb();
  const currentRes = db.prepare('SELECT * FROM reservations WHERE id = ?').get(reservationId) as any;
  if (!currentRes) {
    throw new Error('ไม่พบรายการจองนี้');
  }

  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION');
  try {
    if (data.target_table_number) {
      const targetTable = getTableByNumber(data.target_table_number);
      if (!targetTable) throw new Error(`ไม่พบโต๊ะเป้าหมาย ${data.target_table_number}`);
      if (targetTable.id !== currentRes.table_id && targetTable.status !== 'AVAILABLE') {
        throw new Error(`โต๊ะเป้าหมาย ${data.target_table_number} ไม่ว่าง`);
      }

      if (targetTable.id !== currentRes.table_id) {
        db.prepare("UPDATE tables SET status = 'AVAILABLE', updated_at = ? WHERE id = ?").run(now, currentRes.table_id);
        const newStatus = currentRes.payment_status === 'fully_paid' ? 'PAID' : 'RESERVED';
        db.prepare('UPDATE tables SET status = ?, updated_at = ? WHERE id = ?').run(newStatus, now, targetTable.id);
        db.prepare('UPDATE reservations SET table_id = ? WHERE id = ?').run(targetTable.id, reservationId);
      }
    }

    db.prepare(`
      UPDATE reservations SET
        booker_name = COALESCE(?, booker_name),
        booker_phone = COALESCE(?, booker_phone),
        booker_batch = COALESCE(?, booker_batch),
        note = COALESCE(?, note),
        updated_at = ?
      WHERE id = ?
    `).run(
      data.booker_name || null,
      data.booker_phone || null,
      data.booker_batch || null,
      data.note || null,
      now,
      reservationId
    );

    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('RESERVATION_UPDATED', `แก้ไขข้อมูลการจอง #${reservationId}`, now);

    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function updateTablePrice(
  tableNumber: number,
  price: number,
  depositAmount?: number
) {
  const db = getDb();
  const table = getTableByNumber(tableNumber);
  if (!table) {
    throw new Error(`ไม่พบโต๊ะหมายเลข ${tableNumber}`);
  }
  if (price <= 0) {
    throw new Error('ราคาโต๊ะต้องมากกว่า 0 บาท');
  }

  const now = new Date().toISOString();
  const deposit = depositAmount !== undefined && depositAmount > 0 
    ? Math.min(depositAmount, price) 
    : Math.min(table.deposit_amount, price);

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`
      UPDATE tables 
      SET price = ?, deposit_amount = ?, updated_at = ? 
      WHERE table_number = ?
    `).run(price, deposit, now, tableNumber);

    // If table is currently reserved, sync reservation total_price and remaining_balance
    if (table.reservation_id) {
      const paid = table.deposit_paid || 0;
      const remaining = Math.max(0, price - paid);
      db.prepare(`
        UPDATE reservations 
        SET total_price = ?, remaining_balance = ?, updated_at = ?
        WHERE id = ?
      `).run(price, remaining, now, table.reservation_id);
    }

    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('TABLE_PRICE_UPDATED', `ปรับราคาโต๊ะ ${tableNumber} เป็น ${price} บาท (มัดจำ ${deposit} บาท)`, now);

    db.exec('COMMIT');
    return getTableByNumber(tableNumber);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function updateAllAvailableTablesPrice(
  price: number,
  defaultDeposit?: number
) {
  const db = getDb();
  if (price <= 0) {
    throw new Error('ราคาโต๊ะต้องมากกว่า 0 บาท');
  }

  const now = new Date().toISOString();
  const deposit = defaultDeposit !== undefined && defaultDeposit > 0
    ? Math.min(defaultDeposit, price)
    : Math.min(1000, price);

  db.exec('BEGIN TRANSACTION');
  try {
    const result = db.prepare(`
      UPDATE tables 
      SET price = ?, deposit_amount = ?, updated_at = ? 
      WHERE status = 'AVAILABLE'
    `).run(price, deposit, now);

    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('table_default_price', String(price));
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('table_default_deposit', String(deposit));

    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('BULK_TABLE_PRICE_UPDATED', `ปรับราคาโต๊ะว่างทั้งหมดเป็น ${price} บาท (มัดจำ ${deposit} บาท)`, now);

    db.exec('COMMIT');
    return {
      updated_count: (result as any).changes || 0,
      price,
      deposit
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function cancelReservation(reservationId: number) {
  const db = getDb();
  const currentRes = db.prepare('SELECT * FROM reservations WHERE id = ?').get(reservationId) as any;
  if (!currentRes) {
    throw new Error('ไม่พบรายการจองนี้');
  }

  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare("UPDATE tables SET status = 'AVAILABLE', updated_at = ? WHERE id = ?").run(now, currentRes.table_id);
    db.prepare('DELETE FROM reservations WHERE id = ?').run(reservationId);
    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('RESERVATION_CANCELLED', `ยกเลิกการจอง #${reservationId}`, now);
    db.exec('COMMIT');
    return true;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getDashboardStats() {
  const db = getDb();
  const totalTables = 107;
  
  const statusCounts = db.prepare(`
    SELECT status, COUNT(*) as count FROM tables GROUP BY status
  `).all() as { status: string; count: number }[];

  const counts: Record<string, number> = {
    AVAILABLE: 0,
    RESERVED: 0,
    PAID: 0,
    LOCKED: 0
  };

  statusCounts.forEach(sc => {
    counts[sc.status] = sc.count;
  });

  const paymentStats = db.prepare(`
    SELECT 
      SUM(deposit_paid) as total_deposit_collected,
      SUM(remaining_balance) as total_remaining_balance,
      SUM(total_price) as total_booking_value
    FROM reservations
  `).get() as {
    total_deposit_collected: number | null;
    total_remaining_balance: number | null;
    total_booking_value: number | null;
  };

  return {
    total_tables: totalTables,
    available_tables: counts.AVAILABLE || 0,
    reserved_tables: counts.RESERVED || 0,
    paid_tables: counts.PAID || 0,
    locked_tables: counts.LOCKED || 0,
    total_deposit_collected: paymentStats?.total_deposit_collected || 0,
    total_remaining_balance: paymentStats?.total_remaining_balance || 0,
    total_booking_value: paymentStats?.total_booking_value || 0
  };
}

export function getSettings(): Record<string, string> {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  rows.forEach(r => { map[r.key] = r.value; });
  return map;
}

export function updateSetting(key: string, value: string) {
  const db = getDb();
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}

export function getActivityLogs(limit = 50) {
  const db = getDb();
  return db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT ?').all(limit);
}

// Shirt System Types & Database Operations
export interface ShirtType {
  id: number;
  name: string;
  description: string;
  price: number;
  image_front: string;
  image_back: string;
  sizes_json: string;
  is_active: number;
  sort_order: number;
  created_at: string;
}

export interface ShirtOrderItem {
  shirt_type_id: number;
  shirt_name: string;
  size: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface ShirtOrder {
  id: number;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  customer_batch?: string | null;
  delivery_type: 'pickup' | 'delivery';
  delivery_address?: string | null;
  shipping_fee: number;
  items_json: string;
  items?: ShirtOrderItem[];
  total_quantity: number;
  total_price: number;
  payment_status: 'unpaid' | 'paid';
  slip_url?: string | null;
  order_status: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
  note?: string | null;
  created_at: string;
  updated_at: string;
}

export function getShirtTypes(): ShirtType[] {
  const db = getDb();
  return db.prepare('SELECT * FROM shirt_types WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all() as unknown as ShirtType[];
}

export function getAllShirtTypesAdmin(): ShirtType[] {
  const db = getDb();
  return db.prepare('SELECT * FROM shirt_types ORDER BY sort_order ASC, id ASC').all() as unknown as ShirtType[];
}

export function createShirtType(data: {
  name: string;
  description?: string;
  price: number;
  image_front?: string;
  image_back?: string;
  sizes_json?: string;
  is_active?: number;
}): ShirtType {
  const db = getDb();
  const now = new Date().toISOString();
  const defaultSizes = JSON.stringify(['M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']);
  const result = db.prepare(`
    INSERT INTO shirt_types (name, description, price, image_front, image_back, sizes_json, is_active, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    data.name,
    data.description || '',
    data.price || 350,
    data.image_front || '/shirt_polo_front.svg',
    data.image_back || '/shirt_polo_back.svg',
    data.sizes_json || defaultSizes,
    data.is_active ?? 1,
    now
  );
  return db.prepare('SELECT * FROM shirt_types WHERE id = ?').get(result.lastInsertRowid) as unknown as ShirtType;
}

export function updateShirtType(id: number, data: {
  name?: string;
  description?: string;
  price?: number;
  image_front?: string;
  image_back?: string;
  sizes_json?: string;
  is_active?: number;
  sort_order?: number;
}): ShirtType {
  const db = getDb();
  const current = db.prepare('SELECT * FROM shirt_types WHERE id = ?').get(id) as any;
  if (!current) throw new Error(`ไม่พบแบบเสื้อ ID ${id}`);

  const name = data.name !== undefined ? data.name : current.name;
  const description = data.description !== undefined ? data.description : current.description;
  const price = data.price !== undefined ? data.price : current.price;
  const imageFront = data.image_front !== undefined ? data.image_front : current.image_front;
  const imageBack = data.image_back !== undefined ? data.image_back : current.image_back;
  const isActive = data.is_active !== undefined ? data.is_active : current.is_active;
  const sortOrder = data.sort_order !== undefined ? data.sort_order : current.sort_order;

  db.prepare(`
    UPDATE shirt_types
    SET name = ?, description = ?, price = ?, image_front = ?, image_back = ?, is_active = ?, sort_order = ?
    WHERE id = ?
  `).run(name, description, price, imageFront, imageBack, isActive, sortOrder, id);

  return db.prepare('SELECT * FROM shirt_types WHERE id = ?').get(id) as unknown as ShirtType;
}

export function deleteShirtType(id: number) {
  const db = getDb();
  db.prepare('DELETE FROM shirt_types WHERE id = ?').run(id);
}

export function createShirtOrder(data: {
  customer_name: string;
  customer_phone: string;
  customer_batch?: string;
  delivery_type: 'pickup' | 'delivery';
  delivery_address?: string;
  shipping_fee?: number;
  items: ShirtOrderItem[];
  payment_status?: 'unpaid' | 'paid';
  slip_url?: string;
  note?: string;
}): ShirtOrder {
  const db = getDb();
  const now = new Date().toISOString();
  const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const orderCode = `SHIRT-${dateStr}-${randomSuffix}`;

  const totalQuantity = data.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const itemsSubtotal = data.items.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);
  const shippingFee = data.delivery_type === 'delivery' ? (Number(data.shipping_fee) || 50) : 0;
  const totalPrice = itemsSubtotal + shippingFee;

  db.exec('BEGIN TRANSACTION');
  try {
    const insert = db.prepare(`
      INSERT INTO shirt_orders (
        order_code, customer_name, customer_phone, customer_batch,
        delivery_type, delivery_address, shipping_fee, items_json,
        total_quantity, total_price, payment_status, slip_url,
        order_status, note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run(
      orderCode,
      data.customer_name.trim(),
      data.customer_phone.trim(),
      data.customer_batch ? data.customer_batch.trim() : null,
      data.delivery_type,
      data.delivery_type === 'delivery' ? (data.delivery_address || '').trim() : null,
      shippingFee,
      JSON.stringify(data.items),
      totalQuantity,
      totalPrice,
      data.payment_status || 'unpaid',
      data.slip_url || null,
      'pending',
      data.note ? data.note.trim() : null,
      now,
      now
    );

    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('SHIRT_ORDER_CREATED', `ออเดอร์เสื้อ ${orderCode} โดยคุณ ${data.customer_name} (${totalQuantity} ตัว รวม ${totalPrice} บ.)`, now);

    db.exec('COMMIT');

    const created = db.prepare('SELECT * FROM shirt_orders WHERE order_code = ?').get(orderCode) as unknown as ShirtOrder;
    if (created && created.items_json) {
      try {
        created.items = JSON.parse(created.items_json);
      } catch {
        created.items = [];
      }
    }
    return created;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getAllShirtOrders(): ShirtOrder[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM shirt_orders ORDER BY id DESC').all() as unknown as ShirtOrder[];
  return rows.map(r => {
    let parsedItems: ShirtOrderItem[] = [];
    try {
      if (r.items_json) parsedItems = JSON.parse(r.items_json);
    } catch {}
    return { ...r, items: parsedItems };
  });
}

export function getShirtOrderSummary() {
  const orders = getAllShirtOrders();
  
  const totalOrders = orders.length;
  let totalShirts = 0;
  let totalSales = 0;
  let paidSales = 0;
  let unpaidSales = 0;

  const sizeCounts: Record<string, number> = {
    M: 0,
    L: 0,
    XL: 0,
    '2XL': 0,
    '3XL': 0,
    '4XL': 0,
    '5XL': 0
  };

  const modelCounts: Record<string, number> = {};

  for (const o of orders) {
    if (o.order_status === 'cancelled') continue;
    totalShirts += o.total_quantity;
    totalSales += o.total_price;
    if (o.payment_status === 'paid') {
      paidSales += o.total_price;
    } else {
      unpaidSales += o.total_price;
    }

    if (o.items && Array.isArray(o.items)) {
      for (const it of o.items) {
        const sz = it.size;
        const q = Number(it.quantity) || 0;
        if (sz in sizeCounts) {
          sizeCounts[sz] += q;
        } else {
          sizeCounts[sz] = (sizeCounts[sz] || 0) + q;
        }

        const modelName = it.shirt_name || 'เสื้อรุ่น';
        modelCounts[modelName] = (modelCounts[modelName] || 0) + q;
      }
    }
  }

  return {
    total_orders: totalOrders,
    total_shirts: totalShirts,
    total_sales: totalSales,
    total_revenue: totalSales,
    paid_sales: paidSales,
    unpaid_sales: unpaidSales,
    size_breakdown: sizeCounts,
    size_summary: sizeCounts,
    model_breakdown: modelCounts
  };
}

export function updateShirtOrderStatus(id: number, data: {
  payment_status?: 'unpaid' | 'paid';
  order_status?: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
}) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE shirt_orders
    SET payment_status = COALESCE(?, payment_status),
        order_status = COALESCE(?, order_status),
        updated_at = ?
    WHERE id = ?
  `).run(data.payment_status || null, data.order_status || null, now, id);

  return db.prepare('SELECT * FROM shirt_orders WHERE id = ?').get(id) as unknown as ShirtOrder;
}

export function cancelShirtOrder(id: number) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`UPDATE shirt_orders SET order_status = 'cancelled', updated_at = ? WHERE id = ?`).run(now, id);
  db.prepare('INSERT INTO activity_logs (action, details, created_at) VALUES (?, ?, ?)').run('SHIRT_ORDER_CANCELLED', `ยกเลิกออเดอร์เสื้อ #${id}`, now);
  return true;
}

// Cup System Types & Database Operations
export interface CupType {
  id: number;
  name: string;
  description: string;
  price: number;
  image_front: string;
  image_back: string;
  variants_json: string;
  is_active: number;
  sort_order: number;
  created_at: string;
}

export interface CupOrderItem {
  cup_type_id: number;
  cup_name: string;
  variant: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface CupOrder {
  id: number;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  customer_batch?: string | null;
  delivery_type: 'pickup' | 'delivery';
  delivery_address?: string | null;
  shipping_fee: number;
  items_json: string;
  items?: CupOrderItem[];
  total_quantity: number;
  total_price: number;
  payment_status: 'unpaid' | 'paid';
  slip_url?: string | null;
  order_status: 'pending' | 'confirmed' | 'shipping' | 'shipped' | 'delivered' | 'completed' | 'cancelled';
  note?: string | null;
  created_at: string;
  updated_at: string;
}

export function getCupTypes(): CupType[] {
  const db = getDb();
  return db.prepare('SELECT * FROM cup_types WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all() as unknown as CupType[];
}

export function getAllCupTypesAdmin(): CupType[] {
  const db = getDb();
  return db.prepare('SELECT * FROM cup_types ORDER BY sort_order ASC, id ASC').all() as unknown as CupType[];
}

export function createCupType(data: {
  name: string;
  description?: string;
  price: number;
  image_front?: string;
  image_back?: string;
  variants_json?: string;
  is_active?: number;
}): CupType {
  const db = getDb();
  const now = new Date().toISOString();
  const defaultVariants = JSON.stringify(['มาตรฐาน']);
  const result = db.prepare(`
    INSERT INTO cup_types (name, description, price, image_front, image_back, variants_json, is_active, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    data.name,
    data.description || '',
    data.price || 300,
    data.image_front || '/cup_front.svg',
    data.image_back || '/cup_back.svg',
    data.variants_json || defaultVariants,
    data.is_active ?? 1,
    now
  );
  return db.prepare('SELECT * FROM cup_types WHERE id = ?').get(result.lastInsertRowid) as unknown as CupType;
}

export function updateCupType(id: number, data: {
  name?: string;
  description?: string;
  price?: number;
  image_front?: string;
  image_back?: string;
  variants_json?: string;
  is_active?: number;
  sort_order?: number;
}): CupType {
  const db = getDb();
  const current = db.prepare('SELECT * FROM cup_types WHERE id = ?').get(id) as any;
  if (!current) throw new Error(`ไม่พบแบบแก้ว ID ${id}`);

  const name = data.name !== undefined ? data.name : current.name;
  const description = data.description !== undefined ? data.description : current.description;
  const price = data.price !== undefined ? data.price : current.price;
  const imageFront = data.image_front !== undefined ? data.image_front : current.image_front;
  const imageBack = data.image_back !== undefined ? data.image_back : current.image_back;
  const variantsJson = data.variants_json !== undefined ? data.variants_json : current.variants_json;
  const isActive = data.is_active !== undefined ? data.is_active : current.is_active;
  const sortOrder = data.sort_order !== undefined ? data.sort_order : current.sort_order;

  db.prepare(`
    UPDATE cup_types
    SET name = ?, description = ?, price = ?, image_front = ?, image_back = ?, variants_json = ?, is_active = ?, sort_order = ?
    WHERE id = ?
  `).run(name, description, price, imageFront, imageBack, variantsJson, isActive, sortOrder, id);

  return db.prepare('SELECT * FROM cup_types WHERE id = ?').get(id) as unknown as CupType;
}

export function deleteCupType(id: number) {
  const db = getDb();
  db.prepare('DELETE FROM cup_types WHERE id = ?').run(id);
}

export function createCupOrder(data: {
  customer_name: string;
  customer_phone: string;
  customer_batch?: string;
  delivery_type: 'pickup' | 'delivery';
  delivery_address?: string;
  shipping_fee?: number;
  items: CupOrderItem[];
  payment_status?: 'unpaid' | 'paid';
  slip_url?: string;
  note?: string;
}): CupOrder {
  const db = getDb();
  const now = new Date().toISOString();
  const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const orderCode = `CUP-${dateStr}-${randomSuffix}`;

  const totalQuantity = data.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const itemsSubtotal = data.items.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);
  const shippingFee = data.delivery_type === 'delivery' ? (Number(data.shipping_fee) || 50) : 0;
  const totalPrice = itemsSubtotal + shippingFee;

  db.exec('BEGIN TRANSACTION');
  try {
    const insert = db.prepare(`
      INSERT INTO cup_orders (
        order_code, customer_name, customer_phone, customer_batch,
        delivery_type, delivery_address, shipping_fee, items_json,
        total_quantity, total_price, payment_status, slip_url,
        order_status, note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run(
      orderCode,
      data.customer_name.trim(),
      data.customer_phone.trim(),
      data.customer_batch ? data.customer_batch.trim() : null,
      data.delivery_type,
      data.delivery_type === 'delivery' ? (data.delivery_address || '').trim() : null,
      shippingFee,
      JSON.stringify(data.items),
      totalQuantity,
      totalPrice,
      data.payment_status || 'unpaid',
      data.slip_url || null,
      'pending',
      data.note ? data.note.trim() : null,
      now,
      now
    );

    db.prepare(`
      INSERT INTO activity_logs (action, details, created_at)
      VALUES (?, ?, ?)
    `).run('CUP_ORDER_CREATED', `ออเดอร์แก้ว ${orderCode} โดยคุณ ${data.customer_name} (${totalQuantity} ใบ รวม ${totalPrice} บ.)`, now);

    db.exec('COMMIT');

    const created = db.prepare('SELECT * FROM cup_orders WHERE order_code = ?').get(orderCode) as unknown as CupOrder;
    if (created && created.items_json) {
      try {
        created.items = JSON.parse(created.items_json);
      } catch {
        created.items = [];
      }
    }
    return created;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getAllCupOrders(): CupOrder[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM cup_orders ORDER BY id DESC').all() as unknown as CupOrder[];
  return rows.map(r => {
    let parsedItems: CupOrderItem[] = [];
    try {
      if (r.items_json) parsedItems = JSON.parse(r.items_json);
    } catch {}
    return { ...r, items: parsedItems };
  });
}

export function getCupOrderSummary() {
  const orders = getAllCupOrders();
  
  const totalOrders = orders.length;
  let totalCups = 0;
  let totalSales = 0;
  let paidSales = 0;
  let unpaidSales = 0;

  const modelCounts: Record<string, number> = {};

  for (const o of orders) {
    if (o.order_status === 'cancelled') continue;
    totalCups += o.total_quantity;
    totalSales += o.total_price;
    if (o.payment_status === 'paid') {
      paidSales += o.total_price;
    } else {
      unpaidSales += o.total_price;
    }

    if (o.items && Array.isArray(o.items)) {
      for (const it of o.items) {
        const q = Number(it.quantity) || 0;
        const modelName = it.cup_name || 'แก้วที่ระลึก';
        modelCounts[modelName] = (modelCounts[modelName] || 0) + q;
      }
    }
  }

  return {
    total_orders: totalOrders,
    total_cups: totalCups,
    total_sales: totalSales,
    total_revenue: totalSales,
    paid_sales: paidSales,
    unpaid_sales: unpaidSales,
    model_breakdown: modelCounts
  };
}

export function updateCupOrderStatus(id: number, data: {
  payment_status?: 'unpaid' | 'paid';
  order_status?: 'pending' | 'confirmed' | 'shipping' | 'shipped' | 'delivered' | 'completed' | 'cancelled';
}) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE cup_orders
    SET payment_status = COALESCE(?, payment_status),
        order_status = COALESCE(?, order_status),
        updated_at = ?
    WHERE id = ?
  `).run(data.payment_status || null, data.order_status || null, now, id);

  return db.prepare('SELECT * FROM cup_orders WHERE id = ?').get(id) as unknown as CupOrder;
}

export function cancelCupOrder(id: number) {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`UPDATE cup_orders SET order_status = 'cancelled', updated_at = ? WHERE id = ?`).run(now, id);
  db.prepare('INSERT INTO activity_logs (action, details, created_at) VALUES (?, ?, ?)').run('CUP_ORDER_CANCELLED', `ยกเลิกออเดอร์แก้ว #${id}`, now);
  return true;
}
