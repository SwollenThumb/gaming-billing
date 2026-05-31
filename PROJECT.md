# 游戏台球厅计费收银系统 - 详细项目文档

> 版本: v1.0.0  
> 最后更新: 2025-01  
> 文档类型: 完整技术文档 (含 DDL、API 示例、部署配置)

---

## 目录

1. [项目概述](#1-项目概述)
2. [技术架构](#2-技术架构)
3. [项目目录结构](#3-项目目录结构)
4. [数据库设计 (完整 DDL)](#4-数据库设计)
5. [后端服务架构](#5-后端服务架构)
6. [API 接口文档 (含请求/响应示例)](#6-api-接口文档)
7. [核心业务逻辑详解](#7-核心业务逻辑详解)
8. [前端页面详解](#8-前端页面详解)
9. [认证与权限体系](#9-认证与权限体系)
10. [部署指南](#10-部署指南)
11. [支付对接指南](#11-支付对接指南)
12. [测试指南](#12-测试指南)
13. [已知限制与后续规划](#13-已知限制与后续规划)

---

## 1. 项目概述

### 1.1 系统定位

面向游戏厅/台球厅的一体化计费收银管理系统，覆盖从开台计费到结算收款的全业务流程。

### 1.2 三端架构

| 终端 | 入口路径 | 使用角色 | 核心功能 |
|------|----------|----------|----------|
| **PC 收银台** | `/login` → `/cashier/*` | 收银员/店长 | 开台、结算、零售、会员查询、交班 |
| **手机扫码端** | `/mobile/scan/:token` | 顾客 | 扫码自助下单、支付、输入激活码、会员中心 |
| **管理后台** | `/admin/*` | 管理员/店长 | 设备管理、套餐管理、报表、员工管理 |

### 1.3 核心能力

- **多计费模式**: 按时计费、按场计费、套餐计费，支持超时自动加价
- **双通道开台**: 前台付费生成4位激活码 + 扫码自助在线付费
- **完整会员体系**: 充值(含赠送)、积分(消费/签到)、5级等级、优惠券
- **支付对接**: 微信支付 / 支付宝接口预留，配置即可上线
- **运营管理**: 交班对账、收入报表、设备利用率分析、CSV导出

### 1.4 设备类型支持

| 类型标识 | 名称 | 计费方式 | 典型场景 |
|----------|------|----------|----------|
| `ps5` | PS5 | 按时/套餐 | 主机游戏区 |
| `switch` | Switch | 按时/套餐 | 主机游戏区 |
| `xbox` | Xbox | 按时/套餐 | 主机游戏区 |
| `billiard` | 台球 | 按场/按时 | 台球桌区 |
| `pc` | PC | 按时 | 电脑区 |
| `other` | 其他 | 按时/按场 | 扩展设备 |

---

## 2. 技术架构

### 2.1 技术栈总览

| 层次 | 技术 | 版本 | 说明 |
|------|------|------|------|
| 前端框架 | React | 18.x | SPA 单页应用，函数组件 + Hooks |
| 类型系统 | TypeScript | 5.x | 全量类型覆盖 |
| 构建工具 | Vite | 6.x | HMR 开发 + Rollup 生产构建 |
| 样式方案 | Tailwind CSS | 3.x | 原子化 CSS，自定义主题 |
| 前端路由 | React Router | 7.x | BrowserRouter，嵌套路由 |
| 图表库 | Recharts | 2.x | 折线图、饼图、柱状图 |
| HTTP 客户端 | Axios | 1.x | 请求拦截器(JWT注入) |
| 后端框架 | Express | 4.x | RESTful API |
| 数据库 | SQLite (sql.js) | WASM | 内存运行 + 磁盘持久化 |
| 认证 | jsonwebtoken | 9.x | JWT 双 Token 体系 |
| 密码 | bcryptjs | 2.x | bcrypt 哈希(cost=10) |
| 二维码 | qrcode | 1.x | DataURL / Buffer 输出 |
| UUID | uuid | 9.x | 设备 qr_token 生成 |
| 文件上传 | multer | 1.x | 商品图片上传(预留) |
| 跨域 | cors | 2.x | 开发环境 CORS |

### 2.2 架构示意图

```
┌─────────────────────────────────────────────────────────┐
│                     浏览器                               │
│  ┌──────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ PC收银台  │  │  手机扫码端   │  │   管理后台        │  │
│  │ /cashier  │  │ /mobile/*    │  │   /admin/*       │  │
│  └────┬─────┘  └──────┬───────┘  └────────┬─────────┘  │
│       │               │                    │            │
│       └───────────────┼────────────────────┘            │
│                       │ Axios + JWT Bearer              │
└───────────────────────┼─────────────────────────────────┘
                        │
          ┌─────────────┼─────────────────┐
          │   Vite Dev Server (:5173)      │
          │   代理 /api/* → :3001          │
          └─────────────┼─────────────────┘
                        │ HTTP
          ┌─────────────┼─────────────────┐
          │   Express Server (:3001)       │
          │   ┌────────┴────────┐          │
          │   │  认证中间件      │          │
          │   │  authMiddleware  │          │
          │   │  memberAuth      │          │
          │   └────────┬────────┘          │
          │            │                   │
          │   ┌────────┴────────┐          │
          │   │  业务路由        │          │
          │   │  14个 Router     │          │
          │   └────────┬────────┘          │
          │            │                   │
          │   ┌────────┴────────┐          │
          │   │  服务层          │          │
          │   │  billing.js      │          │
          │   │  activation.js   │          │
          │   │  payment.js      │          │
          │   │  qrcode.js       │          │
          │   └────────┬────────┘          │
          │            │                   │
          │   ┌────────┴────────┐          │
          │   │  sql.js (SQLite) │          │
          │   │  内存 + 磁盘     │          │
          │   │  20张表          │          │
          │   └─────────────────┘          │
          └────────────────────────────────┘
```

### 2.3 数据库引擎说明

系统使用 **sql.js** (SQLite 编译为 WebAssembly) 作为数据库引擎：

- **内存运行**: 所有读写操作在内存中完成，性能极高
- **磁盘持久化**: 通过 `debouncedSave()` 在写入操作后 1 秒延迟保存到磁盘
- **事务安全**: `inTransaction` 标志位防止事务期间触发 debouncedSave 导致数据不一致
- **参数清洗**: `sanitize()` 函数将所有 `undefined` 参数转为 `null`，防止 sql.js 类型错误
- **启动流程**: 检测 `data/gaming-billing.db` 文件 → 存在则加载到内存 → 不存在则创建新库并执行 `schema.sql` + `seedData()`

---

## 3. 项目目录结构

```
gaming-billing/
├── package.json                    # 前端依赖 (React/Vite/Tailwind/Recharts)
├── vite.config.ts                  # Vite 配置: @别名 + API代理(:5173→:3001)
├── tailwind.config.ts              # Tailwind 主题: primary(蓝) + accent(紫)
├── tsconfig.json                   # TypeScript 配置
├── tsconfig.node.json              # Node 端 TS 配置
├── postcss.config.js               # PostCSS (Tailwind + autoprefixer)
├── index.html                      # HTML 入口
│
├── server/                         # ========== 后端服务 ==========
│   ├── package.json                # 后端依赖 (Express/sql.js/jwt/bcrypt/qrcode)
│   ├── src/
│   │   ├── index.js                # Express 入口: 中间件 + 路由挂载 + 启动
│   │   ├── db/
│   │   │   ├── schema.sql          # 数据库 DDL (20张表 + 索引)
│   │   │   └── index.js            # sql.js 初始化 + CRUD 工具 + 种子数据
│   │   ├── middleware/
│   │   │   └── auth.js             # JWT 认证中间件 (员工/会员/角色检查)
│   │   ├── services/
│   │   │   ├── billing.js          # 计费引擎 (费用计算/折扣/优惠券/积分/结算)
│   │   │   ├── activation.js       # 4位激活码 (生成/验证/清理)
│   │   │   ├── payment.js          # 支付编排 (订单号/创建/标记支付/余额支付)
│   │   │   └── qrcode.js           # 二维码生成 (DataURL/Buffer)
│   │   └── routes/
│   │       ├── auth.js             # 员工认证 (登录/刷新/个人信息/改密)
│   │       ├── member-auth.js      # 会员认证 (短信/登录/注册/个人信息)
│   │       └── index.js            # 所有业务路由 (14个 Router, ~60个端点)
│   └── data/                       # 运行时数据 (自动创建)
│       └── gaming-billing.db       # SQLite 数据库文件
│
├── src/                            # ========== 前端源码 ==========
│   ├── main.tsx                    # React 入口 (Provider 嵌套)
│   ├── App.tsx                     # 路由配置 (3个终端 + 保护路由)
│   ├── types.ts                    # TypeScript 类型定义 (全量)
│   ├── index.css                   # Tailwind 指令 + 全局样式
│   │
│   ├── lib/                        # 工具库
│   │   ├── api.ts                  # Axios 实例 + JWT 拦截器
│   │   ├── auth.tsx                # 员工认证 Context (login/logout/state)
│   │   ├── member-auth.tsx         # 会员认证 Context
│   │   └── utils.ts                # 工具函数 (cn/格式化/状态映射)
│   │
│   ├── components/                 # 组件
│   │   ├── ui/                     # 基础 UI (7个)
│   │   │   ├── button.tsx          # 按钮 (default/primary/danger/outline/ghost)
│   │   │   ├── card.tsx            # 卡片 (Card/CardHeader/CardContent/CardFooter)
│   │   │   ├── input.tsx           # 输入框 + Select + Textarea
│   │   │   ├── badge.tsx           # 标签 (状态色)
│   │   │   ├── dialog.tsx          # 弹窗 (模态框)
│   │   │   └── toast.tsx           # 消息提示 (ToastProvider + useToast)
│   │   ├── cashier/
│   │   │   └── Layout.tsx          # 收银台侧边栏布局
│   │   └── mobile/
│   │       └── MobileLayout.tsx    # 手机端底部导航布局
│   │
│   └── pages/                      # 页面
│       ├── Login.tsx               # 员工登录 (渐变背景 + 表单)
│       ├── cashier/                # PC 收银台 (6个页面)
│       │   ├── Dashboard.tsx       # 今日概览
│       │   ├── FloorPlan.tsx       # 座位图 (核心页面)
│       │   ├── ActiveSessions.tsx  # 进行中会话
│       │   ├── RetailSale.tsx      # 零售快卖
│       │   ├── MemberLookup.tsx    # 会员查询
│       │   └── ShiftReport.tsx     # 交班管理
│       ├── mobile/                 # 手机扫码端 (4个页面)
│       │   ├── Landing.tsx         # 扫码落地页
│       │   ├── Payment.tsx         # 支付确认
│       │   ├── CodeEntry.tsx       # 激活码输入
│       │   └── MemberCenter.tsx    # 会员中心
│       └── admin/                  # 管理后台 (10个页面)
│           ├── Dashboard.tsx       # 经营看板
│           ├── DeviceManagement.tsx# 设备管理
│           ├── ZoneManagement.tsx  # 分区管理
│           ├── PackageManagement.tsx# 套餐管理
│           ├── ProductManagement.tsx# 商品管理
│           ├── MemberManagement.tsx# 会员管理
│           ├── CouponManagement.tsx# 优惠券管理
│           ├── StaffManagement.tsx # 员工管理
│           ├── OrderHistory.tsx    # 订单历史
│           └── Settings.tsx        # 系统设置
│
└── PROJECT.md                      # 项目文档 (本文件)
```

---

## 4. 数据库设计

### 4.1 全局设置

```sql
PRAGMA foreign_keys = ON;    -- 启用外键约束
PRAGMA journal_mode = WAL;   -- Write-Ahead Logging 模式
```

### 4.2 完整 DDL (20张表)

#### 4.2.1 基础数据表

**zones (区域/分区)**

```sql
CREATE TABLE IF NOT EXISTS zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,                              -- 分区名称
  type TEXT NOT NULL CHECK(type IN ('gaming', 'billiard')),# 分区类型: gaming=游戏, billiard=台球
  description TEXT DEFAULT '',                            -- 描述
  sort_order INTEGER DEFAULT 0,                           -- 排序权重
  is_active INTEGER DEFAULT 1,                            -- 软删除标志
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
```

**devices (设备/球台)**

```sql
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zone_id INTEGER NOT NULL REFERENCES zones(id),          -- 所属分区
  name TEXT NOT NULL,                                     -- 设备名称 (如 "PS5-01")
  device_type TEXT NOT NULL CHECK(device_type IN
    ('ps5', 'switch', 'xbox', 'billiard', 'pc', 'other')),# 设备类型
  billing_mode TEXT NOT NULL DEFAULT 'both' CHECK(billing_mode IN
    ('time', 'session', 'both')),                         -- 计费模式: time=按时, session=按场, both=两者
  hourly_rate REAL NOT NULL DEFAULT 0,                    -- 时价 (元/小时)
  session_rate REAL NOT NULL DEFAULT 0,                   -- 场价 (元/场)
  status TEXT NOT NULL DEFAULT 'available' CHECK(status IN
    ('available', 'active', 'maintenance', 'offline')),   -- 设备状态
  qr_token TEXT NOT NULL UNIQUE,                          -- 二维码Token (16位uuid片段)
  notes TEXT DEFAULT '',                                   -- 备注
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_devices_zone ON devices(zone_id);
CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);
```

**billing_packages (计费套餐)**

```sql
CREATE TABLE IF NOT EXISTS billing_packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                                     -- 套餐名称 (如 "2小时畅玩")
  type TEXT NOT NULL CHECK(type IN ('time', 'session')),  -- 套餐类型
  duration_minutes INTEGER,                               -- 时长(分钟), type=time时使用
  session_count INTEGER DEFAULT 1,                        -- 场次, type=session时使用
  price REAL NOT NULL,                                    -- 售价 (元)
  original_price REAL,                                    -- 原价 (划线价)
  applicable_zone_id INTEGER REFERENCES zones(id),        -- 适用分区 (NULL=全部)
  applicable_device_type TEXT,                            -- 适用设备类型 (NULL=全部)
  member_only INTEGER DEFAULT 0,                          -- 是否会员专享
  member_price REAL,                                      -- 会员价 (NULL=无会员价)
  description TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
```

**products (零售商品)**

```sql
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                                     -- 商品名称
  category TEXT NOT NULL DEFAULT 'other' CHECK(category IN
    ('drink', 'snack', 'food', 'other')),                 -- 分类
  price REAL NOT NULL,                                    -- 售价
  cost_price REAL DEFAULT 0,                              -- 成本价
  stock INTEGER DEFAULT -1,                               -- 库存 (-1=无限)
  image_url TEXT DEFAULT '',                              -- 图片URL
  is_active INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
```

#### 4.2.2 核心业务表

**sessions (消费会话)** - 系统核心表

```sql
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id INTEGER NOT NULL REFERENCES devices(id),      -- 关联设备
  member_id INTEGER REFERENCES members(id),               -- 关联会员 (可为空=散客)
  billing_mode TEXT NOT NULL CHECK(billing_mode IN
    ('time', 'session', 'mixed')),                        -- 实际计费模式
  package_id INTEGER REFERENCES billing_packages(id),     -- 关联套餐 (可为空)
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN
    ('pending', 'active', 'paused', 'completed', 'cancelled')), # 会话状态
  start_time TEXT,                                        -- 实际开始时间 (激活码验证后设置)
  end_time TEXT,                                          -- 结束时间
  planned_duration INTEGER,                               -- 计划时长(分钟)
  actual_duration INTEGER,                                -- 实际时长(分钟)
  session_count INTEGER DEFAULT 0,                        -- 实际场次
  base_amount REAL DEFAULT 0,                             -- 基础费用
  extra_amount REAL DEFAULT 0,                            -- 超时/加时费用
  retail_amount REAL DEFAULT 0,                           -- 零售商品费用
  total_amount REAL DEFAULT 0,                            -- 合计 (基础+超时+零售)
  discount_amount REAL DEFAULT 0,                         -- 折扣金额
  final_amount REAL DEFAULT 0,                            -- 最终金额 (total-discount)
  payment_method TEXT CHECK(payment_method IN
    ('wechat', 'alipay', 'cash', 'balance', 'mixed')),   -- 支付方式
  payment_status TEXT DEFAULT 'unpaid' CHECK(payment_status IN
    ('unpaid', 'paid', 'refunded', 'partial')),          -- 支付状态
  activated_by_code TEXT,                                 -- 激活使用的验证码
  coupon_id INTEGER,                                      -- 使用的优惠券ID
  points_used INTEGER DEFAULT 0,                          -- 使用的积分数
  created_by INTEGER REFERENCES users(id),                -- 创建人(员工)
  notes TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_device ON sessions(device_id, status);
CREATE INDEX IF NOT EXISTS idx_sessions_member ON sessions(member_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON sessions(status);
```

**session_items (会话明细)**

```sql
CREATE TABLE IF NOT EXISTS session_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, # 级联删除
  product_id INTEGER REFERENCES products(id),             -- 关联商品 (超时费为空)
  item_name TEXT NOT NULL,                                -- 项目名称 (冗余存储)
  quantity INTEGER NOT NULL DEFAULT 1,                    -- 数量
  unit_price REAL NOT NULL,                               -- 单价
  amount REAL NOT NULL,                                   -- 小计
  category TEXT NOT NULL DEFAULT 'retail' CHECK(category IN
    ('retail', 'overtime', 'addon', 'package'))           -- 明细类型
);
CREATE INDEX IF NOT EXISTS idx_session_items_session ON session_items(session_id);
```

**activation_codes (4位激活码)**

```sql
CREATE TABLE IF NOT EXISTS activation_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,                                     -- 4位数字码 (1000-9999)
  device_id INTEGER NOT NULL REFERENCES devices(id),      -- 目标设备
  session_id INTEGER NOT NULL REFERENCES sessions(id),    -- 关联会话
  status TEXT NOT NULL DEFAULT 'generated' CHECK(status IN
    ('generated', 'used', 'expired')),                    -- 状态
  generated_by INTEGER REFERENCES users(id),              -- 生成员工
  generated_at TEXT DEFAULT (datetime('now', 'localtime')),
  used_at TEXT,                                           -- 使用时间
  expires_at TEXT NOT NULL                                -- 过期时间 (生成后10分钟)
);
-- 部分唯一索引: 同一时刻只允许一个未使用的码存在
CREATE UNIQUE INDEX IF NOT EXISTS idx_activation_codes_active
  ON activation_codes(code) WHERE status = 'generated';
```

**payments (支付记录)**

```sql
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,                          -- 订单号: GB + YYYYMMDD + 6位序号
  session_id INTEGER REFERENCES sessions(id),             -- 关联会话
  member_id INTEGER REFERENCES members(id),               -- 关联会员
  amount REAL NOT NULL,                                   -- 支付金额
  method TEXT NOT NULL CHECK(method IN
    ('wechat', 'alipay', 'cash', 'balance')),            -- 支付方式
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN
    ('pending', 'paid', 'failed', 'refunded', 'closed')),# 支付状态
  trade_no TEXT,                                          -- 第三方交易号
  pay_time TEXT,                                          -- 支付时间
  callback_raw TEXT,                                      -- 回调原始数据(JSON)
  refund_amount REAL DEFAULT 0,                           -- 退款金额
  refund_time TEXT,                                       -- 退款时间
  description TEXT DEFAULT '',                            -- 描述
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(session_id);
CREATE INDEX IF NOT EXISTS idx_payments_member ON payments(member_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
```

#### 4.2.3 会员体系表

**members (会员)**

```sql
CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,                             -- 手机号 (登录凭证)
  password_hash TEXT,                                     -- 密码哈希 (可选，支持密码登录)
  nickname TEXT DEFAULT '',                               -- 昵称
  avatar_url TEXT DEFAULT '',                             -- 头像
  balance REAL NOT NULL DEFAULT 0,                        -- 账户余额 (元)
  points INTEGER NOT NULL DEFAULT 0,                      -- 当前积分
  tier TEXT NOT NULL DEFAULT 'normal' CHECK(tier IN
    ('normal', 'bronze', 'silver', 'gold', 'platinum')), # 会员等级
  total_spent REAL NOT NULL DEFAULT 0,                    -- 累计消费 (决定等级)
  tier_updated_at TEXT,                                   -- 最近等级变动时间
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN
    ('active', 'frozen', 'cancelled')),                   -- 账户状态
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
```

**member_recharges (充值记录)**

```sql
CREATE TABLE IF NOT EXISTS member_recharges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  amount REAL NOT NULL,                                   -- 充值金额
  bonus_amount REAL DEFAULT 0,                            -- 赠送金额
  payment_method TEXT NOT NULL,                           -- 支付方式
  payment_id INTEGER REFERENCES payments(id),             -- 关联支付记录
  status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN
    ('pending', 'completed', 'refunded')),
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_recharges_member ON member_recharges(member_id);
```

**points_transactions (积分变动)**

```sql
CREATE TABLE IF NOT EXISTS points_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  type TEXT NOT NULL CHECK(type IN
    ('earn', 'spend', 'expire', 'adjust')),               -- 变动类型
  points INTEGER NOT NULL,                                -- 变动积分 (正=获得, 负=消耗)
  balance_after INTEGER NOT NULL,                         -- 变动后余额
  source TEXT NOT NULL DEFAULT '',                        -- 来源描述
  reference_id INTEGER,                                   -- 关联ID (会话/签到等)
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_points_member ON points_transactions(member_id);
```

**coupons (优惠券模板)**

```sql
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                                     -- 券名称
  type TEXT NOT NULL CHECK(type IN
    ('discount', 'cash', 'time')),                        -- 类型: 折扣/代金/时长
  discount_value REAL NOT NULL,                           -- 折扣值 (折扣券=0.8表示8折, 代金券=金额)
  min_amount REAL DEFAULT 0,                              -- 最低消费门槛
  applicable_zones TEXT,                                  -- 适用分区 (JSON数组)
  applicable_devices TEXT,                                -- 适用设备 (JSON数组)
  total_quantity INTEGER DEFAULT -1,                      -- 发行总量 (-1=无限)
  issued_count INTEGER DEFAULT 0,                         -- 已发放数量
  valid_days INTEGER NOT NULL DEFAULT 30,                 -- 领取后有效天数
  start_date TEXT,                                        -- 活动开始日期
  end_date TEXT,                                          -- 活动结束日期
  description TEXT DEFAULT '',
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
```

**member_coupons (会员持有券)**

```sql
CREATE TABLE IF NOT EXISTS member_coupons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  coupon_id INTEGER NOT NULL REFERENCES coupons(id),
  status TEXT NOT NULL DEFAULT 'unused' CHECK(status IN
    ('unused', 'used', 'expired')),                       -- 券状态
  issued_at TEXT DEFAULT (datetime('now', 'localtime')),  -- 领取时间
  used_at TEXT,                                           -- 使用时间
  expires_at TEXT NOT NULL,                               -- 过期时间
  used_in_session INTEGER REFERENCES sessions(id)         -- 使用时关联的会话
);
CREATE INDEX IF NOT EXISTS idx_member_coupons_member ON member_coupons(member_id, status);
```

**check_ins (每日签到)**

```sql
CREATE TABLE IF NOT EXISTS check_ins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  check_in_date TEXT NOT NULL,                            -- 签到日期 (YYYY-MM-DD)
  points_earned INTEGER NOT NULL DEFAULT 0,               -- 获得积分
  consecutive_days INTEGER NOT NULL DEFAULT 1,            -- 连续签到天数
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  UNIQUE(member_id, check_in_date)                        -- 每人每天只能签到一次
);
```

**sms_codes (短信验证码)**

```sql
CREATE TABLE IF NOT EXISTS sms_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,                                    -- 手机号
  code TEXT NOT NULL,                                     -- 验证码
  purpose TEXT NOT NULL DEFAULT 'login' CHECK(purpose IN
    ('login', 'register')),                               -- 用途
  used INTEGER DEFAULT 0,                                 -- 是否已使用
  expires_at TEXT NOT NULL,                               -- 过期时间
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_sms_codes_phone ON sms_codes(phone, used);
```

#### 4.2.4 运营管理表

**users (员工账户)**

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,                          -- 用户名
  password_hash TEXT NOT NULL,                            -- 密码哈希 (bcrypt)
  display_name TEXT NOT NULL DEFAULT '',                  -- 显示名称
  role TEXT NOT NULL DEFAULT 'cashier' CHECK(role IN
    ('owner', 'manager', 'cashier')),                     -- 角色
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT DEFAULT (datetime('now', 'localtime'))
);
```

**shift_reports (交班报告)**

```sql
CREATE TABLE IF NOT EXISTS shift_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES users(id),         -- 员工ID
  shift_start TEXT NOT NULL,                              -- 开班时间
  shift_end TEXT,                                         -- 交班时间
  cash_amount REAL DEFAULT 0,                             -- 现金收入
  wechat_amount REAL DEFAULT 0,                           -- 微信收入
  alipay_amount REAL DEFAULT 0,                           -- 支付宝收入
  balance_recharge_amount REAL DEFAULT 0,                 -- 余额充值收入
  total_sessions INTEGER DEFAULT 0,                       -- 会话总数
  total_retail_sales REAL DEFAULT 0,                      -- 零售总额
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN
    ('open', 'closed', 'verified')),                      -- 状态: 进行中/已交/已审核
  verified_by INTEGER REFERENCES users(id),               -- 审核人
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_shifts_staff ON shift_reports(staff_id);
```

**retail_sales (独立零售)**

```sql
CREATE TABLE IF NOT EXISTS retail_sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_method TEXT NOT NULL,                           -- 支付方式
  total_amount REAL NOT NULL,                             -- 总金额
  status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN
    ('completed', 'refunded')),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS retail_sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL REFERENCES retail_sales(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  product_name TEXT NOT NULL,                             -- 冗余存储商品名
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  amount REAL NOT NULL
);
```

### 4.3 ER 关系图

```
┌─────────┐    1:N    ┌──────────┐    1:N    ┌───────────┐    1:N    ┌───────────────┐
│  zones  │──────────>│ devices  │──────────>│ sessions  │──────────>│ session_items │
│         │           │          │           │           │           │               │
│ name    │           │ name     │           │ device_id │           │ session_id    │
│ type    │           │ qr_token │           │ member_id │           │ product_id    │
│         │           │ status   │           │ status    │           │ amount        │
└─────────┘           └──────────┘           │ amounts   │           └───────────────┘
                            │                │ payment   │
                            │ 1:N            └─────┬─────┘
                            v                      │ 1:N
                   ┌────────────────┐              v
                   │ activation_    │        ┌───────────┐
                   │ codes          │        │ payments  │
                   │ code(4位)      │        │ order_no  │
                   │ expires_at     │        │ amount    │
                   └────────────────┘        │ method    │
                                             └───────────┘

┌──────────┐    1:N    ┌───────────┐
│ members  │──────────>│ sessions  │
│ phone    │           │           │
│ balance  │    1:N    │           │
│ points   │──────────>│ member_   │
│ tier     │           │ recharges │
│ total_   │    1:N    │           │
│ spent    │──────────>│ points_   │
│          │           │ transact  │
│          │    1:N    │           │
│          │──────────>│ member_   │───> coupons
│          │           │ coupons   │
│          │    1:N    │           │
│          │──────────>│ check_ins │
└──────────┘           └───────────┘

┌──────────┐    1:N    ┌───────────┐
│  users   │──────────>│ sessions  │ (created_by)
│ username │           │           │
│ role     │    1:N    │           │
│          │──────────>│ shift_    │
│          │           │ reports   │
└──────────┘           └───────────┘
```

---

## 5. 后端服务架构

### 5.1 入口文件 (server/src/index.js)

Express 应用启动流程:

1. **中间件注册**: cors → express.json → express.urlencoded
2. **公开路由** (无需认证):
   - `/api/auth` — 员工登录/刷新
   - `/api/member-auth` — 会员短信/登录
   - `POST /api/payment/wechat/notify` — 微信支付回调
   - `POST /api/payment/alipay/notify` — 支付宝回调
   - `POST /api/activation/verify` — 激活码验证 (手机端)
   - `GET /api/activation/status/:code` — 激活码状态查询
3. **认证路由** (需员工 Token):
   - 14 个 Router 挂载到 `/api/*`，均通过 `authMiddleware` 保护
4. **会员自助路由**: `/api/member` — 内含 `memberAuthMiddleware`
5. **错误处理**: 全局错误中间件，返回 `{ error: message }`

### 5.2 数据库模块 (server/src/db/index.js)

**核心函数:**

| 函数 | 说明 | 返回值 |
|------|------|--------|
| `initDB()` | 初始化 sql.js，加载/创建数据库，执行种子数据 | Promise |
| `run(sql, params)` | 执行 INSERT/UPDATE/DELETE | `{ changes, lastInsertRowid }` |
| `get(sql, params)` | 查询单行 | `object \| null` |
| `all(sql, params)` | 查询多行 | `object[]` |
| `transaction(fn)` | 事务包装，自动 BEGIN/COMMIT/ROLLBACK | fn() 的返回值 |
| `saveDB()` | 同步导出内存数据库到磁盘文件 | void |
| `sanitize(params)` | 将 undefined 参数转为 null | sanitized array |

**事务安全机制:**

```javascript
let inTransaction = false;

function run(sql, params) {
  db.run(sql, sanitize(params));
  if (!inTransaction) debouncedSave(); // 事务中不触发保存
  return { changes, lastInsertRowid };
}

function transaction(fn) {
  inTransaction = true;
  db.run('BEGIN TRANSACTION');
  try {
    const result = fn();
    db.run('COMMIT');
    inTransaction = false;
    debouncedSave(); // 事务完成后统一保存
    return result;
  } catch (e) {
    db.run('ROLLBACK');
    inTransaction = false;
    throw e;
  }
}
```

### 5.3 种子数据 (首次启动)

| 数据类别 | 内容 |
|----------|------|
| 管理员账号 | `admin` / `admin123` (owner角色) |
| 分区 | PS5区(gaming)、Switch区(gaming)、台球区(billiard) |
| 套餐 | 1小时畅玩(¥30)、2小时畅玩(¥50)、包夜畅玩(¥88)、一局台球(¥38) |
| 商品 | 可乐(¥5)、矿泉水(¥3)、薯片(¥8)、方便面(¥6) |

---

## 6. API 接口文档

### 6.1 全局约定

**请求格式**: `Content-Type: application/json`

**认证方式**: `Authorization: Bearer <token>`

**统一响应格式**:
```json
// 成功
{ "id": 1, "message": "创建成功" }
{ "data": [...], "total": 100 }

// 失败
{ "error": "错误描述" }
```

**分页参数**: `?page=1&limit=20`

### 6.2 员工认证 `/api/auth`

#### POST `/api/auth/login` — 员工登录

**请求:**
```json
{
  "username": "admin",
  "password": "admin123"
}
```

**响应:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "username": "admin",
    "display_name": "系统管理员",
    "role": "owner"
  }
}
```

#### GET `/api/auth/me` — 当前用户信息 [staff]

**响应:**
```json
{
  "id": 1,
  "username": "admin",
  "display_name": "系统管理员",
  "role": "owner"
}
```

#### PUT `/api/auth/password` — 修改密码 [staff]

**请求:**
```json
{
  "oldPassword": "admin123",
  "newPassword": "newpass123"
}
```

### 6.3 会员认证 `/api/member-auth`

#### POST `/api/member-auth/send-code` — 发送验证码

**请求:**
```json
{
  "phone": "13800138000"
}
```

**响应 (开发模式):**
```json
{
  "message": "验证码已发送",
  "code": "123456"    // 开发模式返回验证码，生产环境不返回
}
```

#### POST `/api/member-auth/login` — 手机验证码登录/注册

**请求:**
```json
{
  "phone": "13800138000",
  "code": "123456"
}
```

**响应:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "member": {
    "id": 1,
    "phone": "13800138000",
    "nickname": "用户1380",
    "balance": 0,
    "points": 0,
    "tier": "normal"
  },
  "isNew": true
}
```

### 6.4 分区管理 `/api/zones` [staff]

#### GET `/api/zones` — 分区列表

**响应:**
```json
[
  {
    "id": 1,
    "name": "PS5区",
    "type": "gaming",
    "description": "索尼PS5主机游戏区",
    "sort_order": 1,
    "is_active": 1
  }
]
```

#### POST `/api/zones` — 创建分区 [manager+]

**请求:**
```json
{
  "name": "VIP包间",
  "type": "gaming",
  "description": "VIP游戏包间",
  "sort_order": 10
}
```

### 6.5 设备管理 `/api/devices` [staff]

#### GET `/api/devices` — 设备列表 (含分区和活跃会话)

**响应:**
```json
[
  {
    "id": 1,
    "zone_id": 1,
    "name": "PS5-01",
    "device_type": "ps5",
    "billing_mode": "both",
    "hourly_rate": 30,
    "session_rate": 0,
    "status": "available",
    "qr_token": "a1b2c3d4e5f6g7h8",
    "notes": "",
    "zone_name": "PS5区",
    "active_session_id": null
  }
]
```

#### GET `/api/devices/by-token/:token` — 通过QR Token查设备 (公开)

**响应:**
```json
{
  "id": 1,
  "zone_id": 1,
  "name": "PS5-01",
  "device_type": "ps5",
  "hourly_rate": 30,
  "status": "available",
  "qr_token": "a1b2c3d4e5f6g7h8",
  "zone_name": "PS5区",
  "active_session": null
}
```

#### POST `/api/devices` — 创建设备 [manager+]

**请求:**
```json
{
  "zone_id": 1,
  "name": "PS5-03",
  "device_type": "ps5",
  "billing_mode": "both",
  "hourly_rate": 35,
  "session_rate": 0,
  "notes": "靠近窗户"
}
```

**响应:**
```json
{
  "id": 3,
  "qr_token": "x9y8z7w6v5u4t3s2",
  "message": "创建成功"
}
```

#### GET `/api/devices/:id/qrcode` — 获取设备二维码

**响应:**
```json
{
  "qr_token": "a1b2c3d4e5f6g7h8",
  "dataUrl": "data:image/png;base64,iVBORw0KGgo...",
  "name": "PS5-01"
}
```

### 6.6 套餐管理 `/api/packages` [staff]

#### GET `/api/packages?device_id=1` — 按设备筛选套餐

**响应:**
```json
[
  {
    "id": 1,
    "name": "1小时畅玩",
    "type": "time",
    "duration_minutes": 60,
    "session_count": 1,
    "price": 30,
    "original_price": 40,
    "applicable_zone_id": null,
    "applicable_device_type": null,
    "member_only": 0,
    "member_price": null,
    "description": "",
    "sort_order": 1
  },
  {
    "id": 2,
    "name": "2小时畅玩",
    "type": "time",
    "duration_minutes": 120,
    "price": 50,
    "original_price": 60,
    "member_price": 45
  }
]
```

### 6.7 会话管理 `/api/sessions` [staff]

#### POST `/api/sessions` — 创建会话 (开台)

**请求 (现金开台):**
```json
{
  "device_id": 1,
  "member_id": null,
  "billing_mode": "time",
  "package_id": 2,
  "payment_method": "cash"
}
```

**响应:**
```json
{
  "sessionId": 1,
  "code": "3847"
}
```

**请求 (会员余额开台):**
```json
{
  "device_id": 1,
  "member_id": 5,
  "billing_mode": "time",
  "package_id": 2,
  "payment_method": "balance",
  "points_to_use": 0,
  "coupon_id": null
}
```

#### GET `/api/sessions/active` — 获取所有活跃会话

**响应:**
```json
[
  {
    "id": 1,
    "device_id": 1,
    "member_id": null,
    "billing_mode": "time",
    "package_id": 2,
    "status": "active",
    "start_time": "2025-01-15 14:30:00",
    "planned_duration": 120,
    "base_amount": 50,
    "device_name": "PS5-01",
    "device_type": "ps5",
    "zone_name": "PS5区",
    "member_name": null,
    "package_name": "2小时畅玩"
  }
]
```

#### PUT `/api/sessions/:id/end` — 结束会话并结算

**请求:**
```json
{
  "coupon_id": null,
  "points_to_use": 0
}
```

**响应:**
```json
{
  "baseAmount": 50,
  "extraAmount": 7.5,
  "totalAmount": 57.5,
  "discountAmount": 0,
  "finalAmount": 57.5,
  "pointsUsed": 0,
  "message": "结算完成"
}
```

#### PUT `/api/sessions/:id/add-item` — 添加零售商品到会话

**请求:**
```json
{
  "product_id": 1,
  "quantity": 2
}
```

**响应:**
```json
{
  "message": "添加成功",
  "amount": 10
}
```

#### GET `/api/sessions/history/list` — 历史会话

**查询参数:**
```
?date=2025-01-15&device_id=1&member_id=5&status=completed&page=1&limit=20
```

**响应:**
```json
{
  "data": [
    {
      "id": 1,
      "device_name": "PS5-01",
      "zone_name": "PS5区",
      "member_name": "小明",
      "status": "completed",
      "final_amount": 57.5,
      "payment_method": "cash",
      "created_at": "2025-01-15 14:30:00"
    }
  ],
  "total": 42
}
```

### 6.8 激活码 `/api/activation`

#### POST `/api/activation/generate` — 生成激活码 [staff]

**请求:**
```json
{
  "device_id": 1,
  "session_id": 5
}
```

**响应:**
```json
{
  "code": "7291",
  "expiresAt": "2025-01-15 14:40:00"
}
```

#### POST `/api/activation/verify` — 验证激活码 (公开)

**请求:**
```json
{
  "code": "7291",
  "qr_token": "a1b2c3d4e5f6g7h8"
}
```

**响应 (成功):**
```json
{
  "success": true,
  "sessionId": 5,
  "deviceId": 1
}
```

**响应 (失败):**
```json
{
  "success": false,
  "error": "验证码已过期，请联系前台"
}
```

### 6.9 支付 `/api/payment` [staff]

#### POST `/api/payment/create` — 创建支付订单

**请求:**
```json
{
  "session_id": 5,
  "method": "wechat",
  "member_id": null
}
```

**响应:**
```json
{
  "orderNo": "GB20250115000001",
  "amount": 57.5,
  "method": "wechat"
}
```

#### GET `/api/payment/status/:orderNo` — 查询支付状态

**响应:**
```json
{
  "id": 1,
  "order_no": "GB20250115000001",
  "amount": 57.5,
  "method": "wechat",
  "status": "paid",
  "trade_no": "4200001234202501150000000001",
  "pay_time": "2025-01-15 14:32:00"
}
```

#### GET `/api/payment/daily-summary?date=2025-01-15` — 每日汇总

**响应:**
```json
[
  { "method": "cash", "status": "paid", "count": 15, "total": 450 },
  { "method": "wechat", "status": "paid", "count": 23, "total": 890 },
  { "method": "balance", "status": "paid", "count": 8, "total": 320 }
]
```

### 6.10 会员管理 `/api/members` [staff]

#### GET `/api/members?search=138` — 会员搜索

#### GET `/api/members/:id` — 会员详情 (含可用优惠券)

**响应:**
```json
{
  "id": 5,
  "phone": "13800138000",
  "nickname": "小明",
  "balance": 156.5,
  "points": 1200,
  "tier": "silver",
  "total_spent": 2580,
  "status": "active",
  "coupons": [
    {
      "id": 3,
      "coupon_id": 1,
      "status": "unused",
      "coupon_name": "8折券",
      "coupon_type": "discount",
      "discount_value": 0.8,
      "expires_at": "2025-02-15 00:00:00"
    }
  ]
}
```

#### POST `/api/members/:id/recharge` — 前台充值

**请求:**
```json
{
  "amount": 200,
  "bonus_amount": 20,
  "payment_method": "cash"
}
```

### 6.11 会员自助 `/api/member` [member]

#### POST `/api/member/check-in` — 每日签到

**响应:**
```json
{
  "pointsEarned": 10,
  "consecutiveDays": 2,
  "message": "签到成功！获得10积分"
}
```

#### POST `/api/member/recharge` — 在线充值

**请求:**
```json
{
  "amount": 500,
  "payment_method": "wechat"
}
```

**响应:**
```json
{
  "orderNo": "GB20250115000012",
  "bonus": 75
}
```

> 充值赠送比例: ≥100元送5%, ≥200元送10%, ≥500元送15%

#### POST `/api/member/coupons/claim/:couponId` — 领取优惠券

### 6.12 优惠券管理 `/api/coupons` [staff]

#### POST `/api/coupons` — 创建优惠券 [manager+]

**请求 (折扣券):**
```json
{
  "name": "新店开业8折",
  "type": "discount",
  "discount_value": 0.8,
  "min_amount": 50,
  "total_quantity": 100,
  "valid_days": 30,
  "description": "新店开业全场8折"
}
```

**请求 (代金券):**
```json
{
  "name": "满100减20",
  "type": "cash",
  "discount_value": 20,
  "min_amount": 100,
  "total_quantity": 200,
  "valid_days": 15
}
```

#### POST `/api/coupons/:id/issue` — 发放给指定会员 [manager+]

**请求:**
```json
{
  "member_ids": [1, 2, 3, 5]
}
```

### 6.13 交班管理 `/api/shifts` [staff]

#### POST `/api/shifts/open` — 开班

**响应:**
```json
{
  "id": 1,
  "message": "已开班"
}
```

#### POST `/api/shifts/close` — 交班

**响应:**
```json
{
  "message": "已交班",
  "cashAmount": 450,
  "wechatAmount": 890,
  "alipayAmount": 0,
  "sessionCount": 38,
  "retailTotal": 156
}
```

### 6.14 报表 `/api/reports` [staff]

#### GET `/api/reports/dashboard` — 今日看板

**响应:**
```json
{
  "todayRevenue": 1660,
  "activeSessions": 5,
  "availableDevices": 8,
  "totalDevices": 15,
  "todayMembers": 3,
  "todaySessions": 38,
  "revenueTrend": [
    { "date": "2025-01-09", "total": 1200 },
    { "date": "2025-01-10", "total": 1450 },
    { "date": "2025-01-11", "total": 980 },
    { "date": "2025-01-12", "total": 1780 },
    { "date": "2025-01-13", "total": 2100 },
    { "date": "2025-01-14", "total": 1550 },
    { "date": "2025-01-15", "total": 1660 }
  ],
  "paymentDist": [
    { "method": "cash", "count": 15, "total": 450 },
    { "method": "wechat", "count": 23, "total": 890 },
    { "method": "balance", "count": 8, "total": 320 }
  ]
}
```

#### GET `/api/reports/revenue?start_date=2025-01-01&end_date=2025-01-31&group_by=day` — 收入报表

#### GET `/api/reports/device-utilization` — 设备利用率 (近30天)

**响应:**
```json
[
  {
    "id": 1,
    "name": "PS5-01",
    "device_type": "ps5",
    "zone_name": "PS5区",
    "total_sessions": 120,
    "total_minutes": 8400,
    "total_revenue": 4500
  }
]
```

---

## 7. 核心业务逻辑详解

### 7.1 计费引擎 (billing.js)

#### 7.1.1 费用计算流程

```
输入: session (含 package_id, billing_mode, actual_duration, retail_amount)
                    │
                    ▼
          ┌─────────────────┐
          │ 计算基础费用      │
          │                  │
          │ 有套餐?           │
          │  → 套餐固定价     │
          │  → 检查超时       │
          │                  │
          │ 无套餐按时?       │
          │  → ceil(时长/60)  │
          │    × 时价         │
          │                  │
          │ 无套餐按场?       │
          │  → 场次 × 场价    │
          └────────┬────────┘
                   │
                   ▼
          ┌─────────────────┐
          │ 计算超时费用      │
          │                  │
          │ 套餐且超时?       │
          │  → 超时分钟/15    │
          │    (向上取整)     │
          │    × (时价/4)    │
          └────────┬────────┘
                   │
                   ▼
          ┌─────────────────┐
          │ 应用会员折扣      │
          │                  │
          │ 等级 → 折扣率     │
          │ total × 折扣率    │
          └────────┬────────┘
                   │
                   ▼
          ┌─────────────────┐
          │ 应用优惠券        │
          │                  │
          │ 折扣券: 按比例    │
          │ 代金券: 减金额    │
          │ 时长券: 全免      │
          └────────┬────────┘
                   │
                   ▼
          ┌─────────────────┐
          │ 应用积分抵扣      │
          │                  │
          │ 100积分 = 1元     │
          │ 不超过最终金额    │
          └────────┬────────┘
                   │
                   ▼
          输出: finalAmount
```

#### 7.1.2 计费计算实例

**场景1: 套餐 + 超时 + 金牌会员**

```
套餐: 2小时畅玩 ¥50
实际时长: 145分钟 (超时25分钟)
设备时价: ¥30/小时
会员等级: gold (85折)

计算过程:
  基础费用 = ¥50 (套餐固定价)
  超时费用 = ceil(25/15) × (30/4) = 2 × 7.5 = ¥15
  零售商品 = ¥0
  ─────────────────
  合计 = ¥65
  会员折扣 = ¥65 × 0.85 = ¥55.25
  优惠券 = ¥0
  积分抵扣 = ¥0
  ─────────────────
  最终 = ¥55.25
```

**场景2: 按时计费 + 代金券**

```
计费模式: time
实际时长: 95分钟
设备时价: ¥30/小时
优惠券: 满100减20

计算过程:
  基础费用 = ceil(95/60) × 30 = 2 × 30 = ¥60
  超时费用 = ¥0 (按时计费无超时概念)
  零售商品 = ¥10 (一瓶可乐)
  ─────────────────
  合计 = ¥70
  会员折扣 = ¥0 (普通会员)
  优惠券 = 不满足满100条件，不可使用
  ─────────────────
  最终 = ¥70
```

**场景3: 套餐 + 银牌会员 + 积分抵扣**

```
套餐: 1小时畅玩 ¥30 (会员价¥25)
实际时长: 55分钟 (未超时)
会员等级: silver (9折)
使用积分: 200

计算过程:
  基础费用 = ¥25 (会员套餐价)
  超时费用 = ¥0
  零售商品 = ¥16 (两包薯片)
  ─────────────────
  合计 = ¥41
  会员折扣 = ¥41 × 0.9 = ¥36.9
  积分抵扣 = min(200/100, 36.9) = ¥2
  ─────────────────
  最终 = ¥34.9
  消耗积分 = 200
  获得积分 = floor(34.9) = 34 (消费积分)
```

#### 7.1.3 结算完整流程 (finalizeBilling)

```
1. 计算基础费用 (calculateSessionCost)
   └── 套餐费 / 时价 / 场价 + 超时费

2. 应用会员折扣 (applyMemberDiscount)
   └── 根据 total_spent 确定 tier → 查折扣率

3. 应用优惠券 (applyCoupon)
   └── 检查最低消费 → 按类型计算减免

4. 应用积分抵扣 (applyPointsDiscount)
   └── 100积分=1元, 不超过余额和最终金额

5. 更新会话状态 → completed
   └── 写入所有金额字段

6. 核销优惠券 → used
   └── 记录 used_in_session

7. 扣除积分
   └── 写入 points_transactions (spend)

8. 消费积分 (1元=1积分)
   └── 写入 points_transactions (earn)
   └── 检查并升级等级 (checkAndUpgradeTier)

9. 释放设备 → available
```

### 7.2 激活码系统 (activation.js)

**生成规则:**
- 4位随机数字 (1000-9999)
- 10分钟有效期
- 一次性使用
- 碰撞检测: 最多重试10次，确保当前不存在相同的未过期激活码
- 部分唯一索引: `UNIQUE(code) WHERE status = 'generated'`

**验证流程:**

```
输入: code + qr_token
         │
         ▼
  ┌──────────────────┐
  │ 查找激活码        │
  │ status=generated  │──→ 不存在 → "验证码无效或已使用"
  └────────┬─────────┘
           │
           ▼
  ┌──────────────────┐
  │ 检查过期          │
  │ now > expires_at? │──→ 过期 → 标记expired → "验证码已过期"
  └────────┬─────────┘
           │
           ▼
  ┌──────────────────┐
  │ 检查设备匹配      │
  │ qr_token 一致?    │──→ 不匹配 → "验证码与当前设备不匹配"
  └────────┬─────────┘
           │
           ▼
  ┌──────────────────┐
  │ 激活!             │
  │ 码 → used         │
  │ 会话 → active     │
  │ 设备 → active     │
  └──────────────────┘
```

### 7.3 支付编排 (payment.js)

**订单号格式:** `GB` + `YYYYMMDD` + 6位自增序号

示例: `GB20250115000001` (2025年1月15日第1笔)

**支付流程:**

| 支付方式 | 流程 |
|----------|------|
| **现金** | createPayment → markPaymentPaid → 自动激活设备 |
| **余额** | payWithBalance → 扣余额 → 创建记录 → 自动激活 |
| **微信** | createPayment → 返回orderNo → 拉起支付 → 异步回调markPaymentPaid |
| **支付宝** | createPayment → 返回orderNo → 拉起支付 → 异步回调markPaymentPaid |

**自动激活逻辑:**

当支付完成时 (markPaymentPaid)，如果会话状态为 `pending` 且未通过激活码激活:
```
session.status: pending → active
session.start_time: now
device.status: available → active
```

### 7.4 会员等级系统

**等级门槛:**

| 等级 | 累计消费门槛 | 折扣 | 颜色标识 |
|------|-------------|------|---------|
| normal (普通) | ≥ ¥0 | 无折扣 (1.0) | 灰色 |
| bronze (铜牌) | ≥ ¥500 | 95折 (0.95) | 棕色 |
| silver (银牌) | ≥ ¥2,000 | 9折 (0.90) | 银色 |
| gold (金牌) | ≥ ¥5,000 | 85折 (0.85) | 金色 |
| platinum (铂金) | ≥ ¥10,000 | 8折 (0.80) | 紫色 |

**升级流程:**
- 每次消费结算后自动检查 `total_spent`
- 从高到低遍历门槛，匹配第一个满足条件的等级
- 只升不降，等级变动记录 `tier_updated_at`

**充值赠送:**

| 充值金额 | 赠送比例 | 示例 |
|----------|---------|------|
| ≥ ¥100 | 5% | 充100送5 |
| ≥ ¥200 | 10% | 充200送20 |
| ≥ ¥500 | 15% | 充500送75 |

### 7.5 签到积分系统

**连续签到奖励 (7天循环):**

| 连续天数 | 积分奖励 |
|----------|---------|
| 第1天 | 5分 |
| 第2天 | 10分 |
| 第3天 | 15分 |
| 第4天 | 20分 |
| 第5天 | 25分 |
| 第6天 | 30分 |
| 第7天 | 50分 |
| 第8天 | 5分 (重新循环) |

**积分获取途径:**
- 每日签到: 5-50积分 (连续天数)
- 消费积分: 每消费1元 = 1积分 (结算后自动发放)
- 管理员手动调整

**积分使用:**
- 抵扣比例: 100积分 = 1元
- 在结算时选择使用积分数
- 不超过可用积分余额和最终金额

---

## 8. 前端页面详解

### 8.1 PC 收银台

#### 8.1.1 登录页 (Login.tsx)
- **布局**: 全屏渐变背景 (blue-600 → purple-700) + 居中白色卡片
- **组件**: 系统Logo + 标题 + 用户名/密码表单 + 登录按钮
- **逻辑**: 调用 `/api/auth/login` → 保存Token到localStorage → 跳转 `/cashier`
- **错误处理**: 表单验证 + 服务器错误Toast提示

#### 8.1.2 座位图 (FloorPlan.tsx) — 核心页面
- **布局**: 顶部搜索/筛选栏 + 分区折叠 + 设备网格
- **设备卡片**: 
  - 颜色编码: 绿色=空闲, 蓝色=使用中, 灰色=维护, 红色=离线
  - 显示: 设备名、类型图标、状态、活跃会话时长
- **开台弹窗** (点击空闲设备):
  1. 选择套餐 (下拉列表，自动筛选适用套餐)
  2. 可选输入会员手机号 (查找会员)
  3. 选择支付方式 (现金/微信/支付宝/余额)
  4. 确认后显示4位激活码 (大号数字显示)
- **轮询**: 每5秒自动刷新设备状态

#### 8.1.3 进行中会话 (ActiveSessions.tsx)
- **列表项**: 设备名、会员名、套餐、已用时长、预计剩余
- **操作按钮**:
  - 暂停/恢复: 切换会话状态
  - 添加商品: 弹出商品选择面板
  - 结束结算: 调用结算流程 → 显示费用明细

#### 8.1.4 零售快卖 (RetailSale.tsx)
- **商品网格**: 图片+名称+价格，点击加入购物车
- **购物车侧栏**: 商品列表+数量调整+小计+合计
- **结算**: 选择支付方式 → 创建独立零售订单

#### 8.1.5 会员查询 (MemberLookup.tsx)
- **搜索**: 手机号/昵称模糊搜索
- **详情面板**: 基本信息+等级+余额+积分+优惠券
- **操作**: 充值弹窗 (金额+赠送+支付方式)

#### 8.1.6 交班管理 (ShiftReport.tsx)
- **当前班次**: 开班时间、已统计金额
- **操作**: 开班/交班按钮
- **交班报告**: 现金/微信/支付宝分项、会话数、零售额
- **历史记录**: 表格展示历史班次

#### 8.1.7 今日概览 (Dashboard.tsx)
- **统计卡片**: 今日收入、活跃会话、空闲设备、今日新增会员
- **折线图**: 近7天收入趋势 (Recharts LineChart)
- **饼图**: 今日支付方式分布 (Recharts PieChart)

### 8.2 手机扫码端

#### 8.2.1 扫码落地页 (Landing.tsx)
- **URL格式**: `/mobile/scan/{qrToken}`
- **内容**:
  - 设备信息 (名称、类型、分区)
  - 设备当前状态 (空闲/使用中)
  - 可用套餐列表 (价格、时长、会员价)
  - "已有激活码" 入口按钮 → 跳转 CodeEntry
  - "会员中心" 入口 → 跳转 MemberCenter

#### 8.2.2 支付确认页 (Payment.tsx)
- **订单信息**: 设备、套餐、金额
- **会员登录**: 可选，登录后享会员价
- **支付方式**: 微信支付 / 支付宝 (按钮)
- **逻辑**: 创建支付订单 → 跳转第三方支付 (预留)

#### 8.2.3 激活码输入 (CodeEntry.tsx)
- **界面**: 4位数字显示框 + 数字键盘 (0-9 + 删除 + 确认)
- **逻辑**: 输入完成自动提交验证 → 成功跳转到设备使用页
- **反馈**: 错误时震动提示 + 显示错误原因

#### 8.2.4 会员中心 (MemberCenter.tsx)
- **个人信息**: 头像、昵称、等级徽章
- **资产**: 余额、积分
- **功能入口**:
  - 签到: 一键签到 + 连续天数显示
  - 充值: 金额选择 (100/200/500) + 赠送提示
  - 优惠券: 可用券列表
  - 消费记录: 历史订单

### 8.3 管理后台

#### 8.3.1 经营看板 (admin/Dashboard.tsx)
- **KPI卡片**: 今日收入、月累计、活跃会员、设备利用率
- **趋势图**: 日/周/月收入折线
- **设备排行**: 按收入排序的柱状图
- **支付方式占比**: 饼图

#### 8.3.2 设备管理 (DeviceManagement.tsx)
- **设备表格**: 名称、类型、分区、时价/场价、状态、操作
- **操作**: 编辑、删除(软)、切换维护状态、生成二维码
- **二维码弹窗**: 显示设备二维码图片，支持下载打印
- **新增设备**: 表单 (分区、名称、类型、计费模式、价格)

#### 8.3.3 分区/套餐/商品管理
- 统一的 CRUD 界面: 表格列表 + 新增/编辑弹窗
- 分区: 名称、类型、排序
- 套餐: 名称、类型、时长/场次、价格、会员价、适用范围
- 商品: 名称、分类、售价、成本、库存

#### 8.3.4 会员管理 (MemberManagement.tsx)
- **会员列表**: 手机号、昵称、等级、余额、积分、累计消费
- **详情**: 完整信息 + 优惠券 + 充值记录
- **操作**: 调整余额、调整积分、冻结/解冻

#### 8.3.5 优惠券管理 (CouponManagement.tsx)
- **模板列表**: 名称、类型、折扣值、发行量、已发放、状态
- **创建**: 类型选择 + 折扣值 + 门槛 + 数量 + 有效期
- **发放**: 选择会员批量发放

#### 8.3.6 员工管理 (StaffManagement.tsx)
- **员工列表**: 用户名、显示名、角色、状态
- **操作**: 新增、编辑角色/名称、重置密码、禁用 (仅owner)

#### 8.3.7 订单历史 (OrderHistory.tsx)
- **筛选**: 日期范围、设备、支付方式
- **表格**: 订单号、设备、会员、金额、支付方式、时间
- **导出**: CSV格式下载

#### 8.3.8 系统设置 (Settings.tsx)
- **基础设置**: 店名、地址、联系方式
- **支付配置**: 微信/支付宝商户号、密钥 (预留)
- **短信配置**: 服务商选择、API Key (预留)

---

## 9. 认证与权限体系

### 9.1 JWT 双 Token 体系

| Token 类型 | Payload | 有效期 | 用途 |
|------------|---------|--------|------|
| **staff** | `{ id, username, role, type: "staff" }` | 24小时 | 收银台 + 管理后台 |
| **member** | `{ id, phone, type: "member" }` | 7天 | 手机扫码端 |

**请求头格式:**
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### 9.2 中间件链

```
请求 → authMiddleware → requireRole(...) → 路由处理器
         │
         ├── 检查 Authorization 头
         ├── 解码 JWT Token
         ├── 验证 Token 类型 (staff/member)
         ├── 注入 req.user / req.member
         └── 验证角色权限
```

### 9.3 角色权限矩阵

| 操作 | owner | manager | cashier |
|------|:-----:|:-------:|:-------:|
| 查看所有数据 | Y | Y | Y |
| 日常收银 | Y | Y | Y |
| 查看会员 | Y | Y | Y |
| 零售快卖 | Y | Y | Y |
| 交班管理 | Y | Y | Y |
| 创建/编辑设备 | Y | Y | - |
| 创建/编辑套餐 | Y | Y | - |
| 创建/编辑商品 | Y | Y | - |
| 创建/发放优惠券 | Y | Y | - |
| 手动调整余额/积分 | Y | Y | - |
| 审核交班 | Y | Y | - |
| 查看收入报表 | Y | Y | - |
| 删除数据(软删除) | Y | - | - |
| 员工管理 | Y | - | - |
| 系统设置 | Y | - | - |

### 9.4 前端路由保护

```tsx
// 员工路由保护
<ProtectedRoute>
  <Route path="/cashier/*" />
  <Route path="/admin/*" />    // 额外检查 role
</ProtectedRoute>

// 会员路由: 无强制保护, 部分功能需登录
<Route path="/mobile/*" />
```

---

## 10. 部署指南

### 10.1 开发环境

```bash
# 1. 克隆项目
cd d:/Desktop/考试/gaming-billing

# 2. 安装前端依赖
npm install

# 3. 安装后端依赖
cd server && npm install && cd ..

# 4. 启动后端 (端口 3001)
cd server && node src/index.js
# 输出: [DB] 数据库初始化完成
# 输出: [Server] 服务器运行在 http://localhost:3001

# 5. 启动前端 (端口 5173)
npm run dev
# 输出: Local: http://localhost:5173/

# 6. 访问
# 浏览器打开 http://localhost:5173/login
# 默认账号: admin / admin123
```

### 10.2 生产构建

```bash
# 构建前端
npm run build
# 输出到 dist/ 目录

# TypeScript 检查
npx tsc --noEmit
```

### 10.3 Nginx 反向代理配置

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # 前端静态文件
    location / {
        root /var/www/gaming-billing/dist;
        index index.html;
        try_files $uri $uri/ /index.html;  # SPA 路由回退
    }

    # API 反向代理
    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

# HTTPS 配置 (推荐)
server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /etc/nginx/ssl/cert.pem;
    ssl_certificate_key /etc/nginx/ssl/key.pem;

    # ... 同上 location 配置
}
```

### 10.4 PM2 进程管理

```bash
# 安装 PM2
npm install -g pm2

# 启动后端
cd /var/www/gaming-billing/server
pm2 start src/index.js --name gaming-billing-api

# 设置开机自启
pm2 startup
pm2 save

# 查看状态
pm2 status

# 查看日志
pm2 logs gaming-billing-api
```

### 10.5 Systemd 服务 (Linux)

```ini
# /etc/systemd/system/gaming-billing.service
[Unit]
Description=Gaming Billing API Server
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/gaming-billing/server
ExecStart=/usr/bin/node src/index.js
Restart=on-failure
RestartSec=5
Environment=NODE_ENV=production
Environment=PORT=3001
Environment=JWT_SECRET=your-production-secret-key
Environment=BASE_URL=https://your-domain.com

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable gaming-billing
sudo systemctl start gaming-billing
sudo systemctl status gaming-billing
```

### 10.6 环境变量参考

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| `PORT` | `3001` | 后端服务端口 |
| `JWT_SECRET` | `gaming-billing-secret-2024` | JWT 签名密钥 (**生产环境必须修改**) |
| `BASE_URL` | `http://localhost:5173` | 前端基础URL (二维码生成使用) |
| `WECHAT_APP_ID` | - | 微信公众号 AppID |
| `WECHAT_MCH_ID` | - | 微信商户号 |
| `WECHAT_API_V3_KEY` | - | 微信支付 APIv3 密钥 |
| `WECHAT_SERIAL_NO` | - | 微信支付证书序列号 |
| `WECHAT_PRIVATE_KEY` | - | 微信支付私钥文件路径 |
| `WECHAT_NOTIFY_URL` | - | 微信支付回调URL |
| `ALIPAY_APP_ID` | - | 支付宝应用 AppID |
| `ALIPAY_PRIVATE_KEY` | - | 支付宝应用私钥 |
| `ALIPAY_PUBLIC_KEY` | - | 支付宝公钥 |
| `ALIPAY_NOTIFY_URL` | - | 支付宝回调URL |
| `ALIPAY_RETURN_URL` | - | 支付宝支付完成跳转URL |

---

## 11. 支付对接指南

### 11.1 微信支付对接

**准备工作:**
1. 注册微信商户平台 (pay.weixin.qq.com)
2. 获取商户号 (mch_id)
3. 关联微信公众号/小程序，获取 AppID
4. 配置 APIv3 密钥
5. 下载 API 证书
6. 配置支付回调URL

**对接步骤:**

修改 `server/src/services/payment.js` 中的 `createWechatOrder` 函数:

```javascript
// 需要安装的依赖
// npm install wechatpay-node-v3

import WxPay from 'wechatpay-node-v3';
import fs from 'fs';

const pay = new WxPay({
  appid: WECHAT_CONFIG.appId,
  mchid: WECHAT_CONFIG.mchId,
  serial_no: WECHAT_CONFIG.serialNo,
  key: WECHAT_CONFIG.apiV3Key,
  privateKey: fs.readFileSync(WECHAT_CONFIG.privateKey),
});

export async function createWechatOrder(orderNo, amount, description, openId) {
  const result = await pay.transactions_jsapi({
    description,
    out_trade_no: orderNo,
    notify_url: WECHAT_CONFIG.notifyUrl,
    amount: {
      total: Math.round(amount * 100), // 微信金额单位为分
      currency: 'CNY',
    },
    payer: { openid: openId },
  });
  return result; // 返回 prepay_id
}
```

修改微信支付回调处理 `server/src/routes/index.js`:

```javascript
app.post('/api/payment/wechat/notify', async (req, res) => {
  // 1. 验证签名
  const isValid = verifyWechatNotify(req.headers, req.body);
  if (!isValid) return res.status(401).json({ error: '签名验证失败' });

  // 2. 解密通知数据
  const { resource } = req.body;
  const decrypted = decryptResource(resource, WECHAT_CONFIG.apiV3Key);

  // 3. 标记支付成功
  const { out_trade_no, transaction_id } = decrypted;
  markPaymentPaid(out_trade_no, transaction_id);

  res.json({ code: 'SUCCESS', message: '成功' });
});
```

### 11.2 支付宝对接

**准备工作:**
1. 注册支付宝开放平台 (open.alipay.com)
2. 创建应用获取 AppID
3. 配置应用公钥/私钥
4. 获取支付宝公钥
5. 配置异步通知URL

**对接步骤:**

```javascript
// npm install alipay-sdk

import AlipaySdk from 'alipay-sdk';

const alipaySdk = new AlipaySdk({
  appId: ALIPAY_CONFIG.appId,
  privateKey: ALIPAY_CONFIG.privateKey,
  alipayPublicKey: ALIPAY_CONFIG.publicKey,
});

export async function createAlipayOrder(orderNo, amount, description) {
  const result = await alipaySdk.exec('alipay.trade.wap.pay', {
    notifyUrl: ALIPAY_CONFIG.notifyUrl,
    returnUrl: ALIPAY_CONFIG.returnUrl,
    bizContent: {
      outTradeNo: orderNo,
      totalAmount: amount.toFixed(2),
      subject: description,
    },
  });
  return result; // 返回支付表单HTML
}
```

---

## 12. 测试指南

### 12.1 API 测试 (cURL)

**1. 员工登录:**
```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# 保存返回的 token
TOKEN="eyJhbGciOiJIUzI1NiIs..."
```

**2. 查看设备列表:**
```bash
curl http://localhost:3001/api/devices \
  -H "Authorization: Bearer $TOKEN"
```

**3. 创建会话 (开台):**
```bash
curl -X POST http://localhost:3001/api/sessions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"device_id":1,"billing_mode":"time","package_id":1,"payment_method":"cash"}'
```

**4. 验证激活码:**
```bash
curl -X POST http://localhost:3001/api/activation/verify \
  -H "Content-Type: application/json" \
  -d '{"code":"3847","qr_token":"设备的qr_token"}'
```

**5. 结束会话并结算:**
```bash
curl -X PUT http://localhost:3001/api/sessions/1/end \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{}'
```

**6. 查看看板数据:**
```bash
curl http://localhost:3001/api/reports/dashboard \
  -H "Authorization: Bearer $TOKEN"
```

**7. 发送验证码 (会员):**
```bash
curl -X POST http://localhost:3001/api/member-auth/send-code \
  -H "Content-Type: application/json" \
  -d '{"phone":"13800138000"}'
```

**8. 会员签到:**
```bash
curl -X POST http://localhost:3001/api/member/check-in \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MEMBER_TOKEN"
```

### 12.2 前端构建验证

```bash
# TypeScript 类型检查
npx tsc --noEmit

# 生产构建
npm run build

# 构建产物分析
npm run build -- --mode analyze
```

### 12.3 完整业务流程测试

```
1. 启动系统 → 登录(admin/admin123)
2. 进入座位图 → 确认设备显示为空闲
3. 点击空闲设备 → 选择套餐 → 现金支付 → 记录4位激活码
4. 打开新标签 → /mobile/scan/{qr_token} → 输入激活码 → 验证成功
5. 回到收银台 → 进行中会话 → 确认显示活跃会话
6. 点击结束 → 查看结算明细 → 确认金额计算正确
7. 设备回到空闲状态
```

---

## 13. 已知限制与后续规划

| 项目 | 当前状态 | 技术方案 |
|------|----------|---------|
| **微信支付** | 接口预留，函数桩已实现 | 安装 `wechatpay-node-v3`，配置商户信息 |
| **支付宝** | 接口预留，函数桩已实现 | 安装 `alipay-sdk`，配置应用信息 |
| **短信发送** | 开发模式控制台输出验证码 | 对接阿里云SMS / 腾讯云SMS |
| **游戏进度保存** | 未实现 | sessions 表扩展 `game_state` JSON 字段 |
| **实时状态更新** | 前端轮询 (5-10秒) | WebSocket / SSE 推送 |
| **小票打印** | 未实现 | 热敏打印机 ESC/POS 协议 |
| **多门店支持** | 单店模式 | 添加 `shop_id` 外键，全局租户中间件 |
| **图片上传** | 未启用 | Multer + 本地存储 / OSS |
| **数据备份** | 单文件 SQLite | 定时拷贝 `.db` 文件 + 云同步 |
| **移动端适配** | 响应式基础 | PWA + Service Worker 离线缓存 |

---

## 附录 A: 数据字典速查

| 字段/枚举 | 值 | 含义 |
|-----------|-----|------|
| device_type | ps5 | PS5游戏机 |
| | switch | Nintendo Switch |
| | xbox | Xbox游戏机 |
| | billiard | 台球桌 |
| | pc | 电脑 |
| | other | 其他设备 |
| device_status | available | 空闲可用 |
| | active | 使用中 |
| | maintenance | 维护中 |
| | offline | 离线 |
| billing_mode | time | 按时计费 |
| | session | 按场计费 |
| | both | 两种均可 |
| session_status | pending | 待激活 |
| | active | 进行中 |
| | paused | 已暂停 |
| | completed | 已完成 |
| | cancelled | 已取消 |
| payment_method | wechat | 微信支付 |
| | alipay | 支付宝 |
| | cash | 现金 |
| | balance | 余额 |
| | mixed | 混合支付 |
| member_tier | normal | 普通会员 |
| | bronze | 铜牌 (≥500) |
| | silver | 银牌 (≥2000) |
| | gold | 金牌 (≥5000) |
| | platinum | 铂金 (≥10000) |
| user_role | owner | 所有者 (最高权限) |
| | manager | 经理 |
| | cashier | 收银员 |
| coupon_type | discount | 折扣券 |
| | cash | 代金券 |
| | time | 时长券 (免费时长) |

## 附录 B: Vite 配置详情

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),  // 路径别名
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',      // 开发环境代理
        changeOrigin: true,
      },
    },
  },
});
```

## 附录 C: Tailwind 主题配置

```typescript
// tailwind.config.ts
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe',
          300: '#93c5fd', 400: '#60a5fa', 500: '#3b82f6',
          600: '#2563eb', 700: '#1d4ed8', 800: '#1e40af',
          900: '#1e3a8a',
        },
        accent: {
          50: '#faf5ff', 100: '#f3e8ff', 200: '#e9d5ff',
          300: '#d8b4fe', 400: '#c084fc', 500: '#a855f7',
          600: '#9333ea', 700: '#7e22ce', 800: '#6b21a8',
          900: '#581c87',
        },
      },
    },
  },
  plugins: [],
};
```
