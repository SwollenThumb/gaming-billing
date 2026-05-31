import initSqlJs from 'sql.js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '../../data');
const DB_PATH = join(DATA_DIR, 'gaming-billing.db');
const SCHEMA_PATH = join(__dirname, 'schema.sql');

let db = null;
let saveTimer = null;
let inTransaction = false;

export async function initDB() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

  const SQL = await initSqlJs();

  if (existsSync(DB_PATH)) {
    const buffer = readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
    const schema = readFileSync(SCHEMA_PATH, 'utf-8');
    db.run(schema);
    seedData();
    saveDB();
  }

  db.run('PRAGMA foreign_keys = ON');
  db.run('PRAGMA journal_mode = WAL');
  return db;
}

export function getDB() {
  if (!db) throw new Error('Database not initialized');
  return db;
}

export function saveDB() {
  if (!db) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  writeFileSync(DB_PATH, buffer);
}

function debouncedSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(saveDB, 1000);
}

// 将 undefined 转为 null，防止 sql.js 报错
function sanitize(params = []) {
  return params.map(p => p === undefined ? null : p);
}

// Helper: run INSERT/UPDATE/DELETE
export function run(sql, params = []) {
  db.run(sql, sanitize(params));
  if (!inTransaction) debouncedSave();
  return { changes: db.getRowsModified(), lastInsertRowid: Number(db.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0] || 0) };
}

// Helper: get single row
export function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(sanitize(params));
  if (stmt.step()) {
    const cols = stmt.getColumnNames();
    const vals = stmt.get();
    stmt.free();
    const row = {};
    cols.forEach((c, i) => row[c] = vals[i]);
    return row;
  }
  stmt.free();
  return null;
}

// Helper: get all rows
export function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(sanitize(params));
  const results = [];
  while (stmt.step()) {
    const cols = stmt.getColumnNames();
    const vals = stmt.get();
    const row = {};
    cols.forEach((c, i) => row[c] = vals[i]);
    results.push(row);
  }
  stmt.free();
  return results;
}

// Helper: transaction
export function transaction(fn) {
  inTransaction = true;
  db.run('BEGIN TRANSACTION');
  try {
    const result = fn();
    db.run('COMMIT');
    inTransaction = false;
    debouncedSave();
    return result;
  } catch (e) {
    db.run('ROLLBACK');
    inTransaction = false;
    throw e;
  }
}

function seedData() {
  // 默认管理员
  const hash = bcrypt.hashSync('admin123', 10);
  run(`INSERT OR IGNORE INTO users (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)`,
    ['admin', hash, '系统管理员', 'owner']);

  // 默认分区
  run(`INSERT OR IGNORE INTO zones (name, type, description, sort_order) VALUES (?, ?, ?, ?)`,
    ['PS5区', 'gaming', '索尼PS5主机游戏区', 1]);
  run(`INSERT OR IGNORE INTO zones (name, type, description, sort_order) VALUES (?, ?, ?, ?)`,
    ['Switch区', 'gaming', '任天堂Switch游戏区', 2]);
  run(`INSERT OR IGNORE INTO zones (name, type, description, sort_order) VALUES (?, ?, ?, ?)`,
    ['台球区', 'billiard', '台球桌区域', 3]);

  // 默认套餐
  run(`INSERT OR IGNORE INTO billing_packages (name, type, duration_minutes, price, original_price, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
    ['1小时畅玩', 'time', 60, 30, 40, 1]);
  run(`INSERT OR IGNORE INTO billing_packages (name, type, duration_minutes, price, original_price, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
    ['2小时畅玩', 'time', 120, 50, 60, 2]);
  run(`INSERT OR IGNORE INTO billing_packages (name, type, duration_minutes, price, original_price, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
    ['包夜畅玩(22:00-08:00)', 'time', 600, 88, 120, 3]);
  run(`INSERT OR IGNORE INTO billing_packages (name, type, session_count, price, original_price, applicable_device_type, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ['一局台球', 'session', 1, 38, 48, 'billiard', 4]);

  // 默认商品
  run(`INSERT OR IGNORE INTO products (name, category, price, cost_price, stock, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
    ['可乐', 'drink', 5, 2.5, 100, 1]);
  run(`INSERT OR IGNORE INTO products (name, category, price, cost_price, stock, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
    ['矿泉水', 'drink', 3, 1, 200, 2]);
  run(`INSERT OR IGNORE INTO products (name, category, price, cost_price, stock, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
    ['薯片', 'snack', 8, 4, 50, 3]);
  run(`INSERT OR IGNORE INTO products (name, category, price, cost_price, stock, sort_order) VALUES (?, ?, ?, ?, ?, ?)`,
    ['方便面', 'food', 6, 3, 80, 4]);
}
