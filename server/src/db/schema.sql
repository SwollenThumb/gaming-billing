-- 游戏台球厅计费收银系统 数据库Schema
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- ========== 基础数据 ==========

-- 区域/分区
CREATE TABLE IF NOT EXISTS zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK(type IN ('gaming', 'billiard')),
  description TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);

-- 设备/球台
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_id INTEGER NOT NULL REFERENCES zones(id),
  name TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK(device_type IN ('ps5', 'switch', 'xbox', 'billiard', 'pc', 'other')),
  billing_mode TEXT NOT NULL DEFAULT 'both' CHECK(billing_mode IN ('time', 'session', 'both')),
  hourly_rate REAL NOT NULL DEFAULT 0,
  session_rate REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'active', 'maintenance', 'offline')),
  qr_token TEXT NOT NULL UNIQUE,
  notes TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_devices_zone ON devices(zone_id);
CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);

-- 计费套餐
CREATE TABLE IF NOT EXISTS billing_packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('time', 'session')),
  duration_minutes INTEGER,
  session_count INTEGER DEFAULT 1,
  price REAL NOT NULL,
  original_price REAL,
  applicable_zone_id INTEGER REFERENCES zones(id),
  applicable_device_type TEXT,
  member_only INTEGER DEFAULT 0,
  member_price REAL,
  description TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);

-- 零售商品
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other' CHECK(category IN ('drink', 'snack', 'food', 'other')),
  price REAL NOT NULL,
  cost_price REAL DEFAULT 0,
  stock INTEGER DEFAULT -1,
  image_url TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);

-- ========== 核心业务 ==========

-- 消费会话
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id INTEGER NOT NULL REFERENCES devices(id),
  member_id INTEGER REFERENCES members(id),
  billing_mode TEXT NOT NULL CHECK(billing_mode IN ('time', 'session', 'mixed')),
  package_id INTEGER REFERENCES billing_packages(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'active', 'paused', 'completed', 'cancelled')),
  start_time TEXT,
  end_time TEXT,
  planned_duration INTEGER,
  actual_duration INTEGER,
  session_count INTEGER DEFAULT 0,
  base_amount REAL DEFAULT 0,
  extra_amount REAL DEFAULT 0,
  retail_amount REAL DEFAULT 0,
  total_amount REAL DEFAULT 0,
  discount_amount REAL DEFAULT 0,
  final_amount REAL DEFAULT 0,
  payment_method TEXT CHECK(payment_method IN ('wechat', 'alipay', 'cash', 'balance', 'mixed')),
  payment_status TEXT DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid', 'paid', 'refunded', 'partial')),
  activated_by_code TEXT,
  coupon_id INTEGER,
  points_used INTEGER DEFAULT 0,
  created_by INTEGER REFERENCES users(id),
  notes TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_device ON sessions(device_id, status);
CREATE INDEX IF NOT EXISTS idx_sessions_member ON sessions(member_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);

-- 会话明细
CREATE TABLE IF NOT EXISTS session_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  item_name TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL,
  amount REAL NOT NULL,
  category TEXT NOT NULL DEFAULT 'retail' CHECK(category IN ('retail', 'overtime', 'addon', 'package'))
);
CREATE INDEX IF NOT EXISTS idx_session_items_session ON session_items(session_id);

-- 4位激活码
CREATE TABLE IF NOT EXISTS activation_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,
  device_id INTEGER NOT NULL REFERENCES devices(id),
  session_id INTEGER NOT NULL REFERENCES sessions(id),
  status TEXT NOT NULL DEFAULT 'generated' CHECK(status IN ('generated', 'used', 'expired')),
  generated_by INTEGER REFERENCES users(id),
  generated_at TEXT DEFAULT (datetime('now', 'localtime')),
  used_at TEXT,
  expires_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_activation_codes_active ON activation_codes(code) WHERE status = 'generated';

-- 支付记录
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  session_id INTEGER REFERENCES sessions(id),
  member_id INTEGER REFERENCES members(id),
  amount REAL NOT NULL,
  method TEXT NOT NULL CHECK(method IN ('wechat', 'alipay', 'cash', 'balance')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'failed', 'refunded', 'closed')),
  trade_no TEXT,
  pay_time TEXT,
  callback_raw TEXT,
  refund_amount REAL DEFAULT 0,
  refund_time TEXT,
  description TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(session_id);
CREATE INDEX IF NOT EXISTS idx_payments_member ON payments(member_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- ========== 会员体系 ==========

-- 会员
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  nickname TEXT DEFAULT '',
  avatar_url TEXT DEFAULT '',
  balance REAL NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'normal' CHECK(tier IN ('normal', 'bronze', 'silver', 'gold', 'platinum')),
  total_spent REAL NOT NULL DEFAULT 0,
  tier_updated_at TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'frozen', 'cancelled')),
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);

-- 会员充值记录
CREATE TABLE IF NOT EXISTS member_recharges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  amount REAL NOT NULL,
  bonus_amount REAL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_id INTEGER REFERENCES payments(id),
  status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('pending', 'completed', 'refunded')),
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_recharges_member ON member_recharges(member_id);

-- 积分变动
CREATE TABLE IF NOT EXISTS points_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  type TEXT NOT NULL CHECK(type IN ('earn', 'spend', 'expire', 'adjust')),
  points INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  reference_id INTEGER,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_points_member ON points_transactions(member_id);

-- 优惠券模板
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('discount', 'cash', 'time')),
  discount_value REAL NOT NULL,
  min_amount REAL DEFAULT 0,
  applicable_zones TEXT,
  applicable_devices TEXT,
  total_quantity INTEGER DEFAULT -1,
  issued_count INTEGER DEFAULT 0,
  valid_days INTEGER NOT NULL DEFAULT 30,
  start_date TEXT,
  end_date TEXT,
  description TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);

-- 会员持有的优惠券
CREATE TABLE IF NOT EXISTS member_coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  coupon_id INTEGER NOT NULL REFERENCES coupons(id),
  status TEXT NOT NULL DEFAULT 'unused' CHECK(status IN ('unused', 'used', 'expired')),
  issued_at TEXT DEFAULT (datetime('now', 'localtime')),
  used_at TEXT,
  expires_at TEXT NOT NULL,
  used_in_session INTEGER REFERENCES sessions(id)
);
CREATE INDEX IF NOT EXISTS idx_member_coupons_member ON member_coupons(member_id, status);

-- 每日签到
CREATE TABLE IF NOT EXISTS check_ins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  check_in_date TEXT NOT NULL,
  points_earned INTEGER NOT NULL DEFAULT 0,
  consecutive_days INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  UNIQUE(member_id, check_in_date)
);

-- 短信验证码
CREATE TABLE IF NOT EXISTS sms_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  code TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'login' CHECK(purpose IN ('login', 'register')),
  used INTEGER DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_sms_codes_phone ON sms_codes(phone, used);

-- ========== 运营管理 ==========

-- 员工账户
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'cashier' CHECK(role IN ('owner', 'manager', 'cashier')),
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);

-- 交班报告
CREATE TABLE IF NOT EXISTS shift_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES users(id),
  shift_start TEXT NOT NULL,
  shift_end TEXT,
  cash_amount REAL DEFAULT 0,
  wechat_amount REAL DEFAULT 0,
  alipay_amount REAL DEFAULT 0,
  balance_recharge_amount REAL DEFAULT 0,
  total_sessions INTEGER DEFAULT 0,
  total_retail_sales REAL DEFAULT 0,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'closed', 'verified')),
  verified_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_shifts_staff ON shift_reports(staff_id);

-- 独立零售销售
CREATE TABLE IF NOT EXISTS retail_sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_method TEXT NOT NULL,
  total_amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed', 'refunded')),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS retail_sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL REFERENCES retail_sales(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  amount REAL NOT NULL
);
