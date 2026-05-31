import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { run, get, all, transaction } from '../db/index.js';
import { authMiddleware, memberAuthMiddleware, optionalMemberAuth, requireRole, wrap } from '../middleware/auth.js';
import { generateActivationCode, verifyActivationCode, cleanupExpiredCodes } from '../services/activation.js';
import { finalizeBilling, getCheckinReward, checkAndUpgradeTier } from '../services/billing.js';
import { createPayment, markPaymentPaid, payWithBalance } from '../services/payment.js';
import { generateQRDataUrl, generateQRImage } from '../services/qrcode.js';

// ==================== 分区管理 ====================
export const zoneRouter = Router();

zoneRouter.get('/', wrap(async (req, res) => {
  const zones = all('SELECT * FROM zones WHERE is_active = 1 ORDER BY sort_order');
  res.json(zones);
}));

zoneRouter.post('/', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, type, description, sort_order } = req.body;
  const result = run('INSERT INTO zones (name, type, description, sort_order) VALUES (?, ?, ?, ?)',
    [name, type, description || '', sort_order || 0]);
  res.json({ id: result.lastInsertRowid, message: '创建成功' });
}));

zoneRouter.put('/:id', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, type, description, sort_order, is_active } = req.body;
  run(`UPDATE zones SET name = COALESCE(?, name), type = COALESCE(?, type),
       description = COALESCE(?, description), sort_order = COALESCE(?, sort_order),
       is_active = COALESCE(?, is_active), updated_at = datetime('now', 'localtime') WHERE id = ?`,
    [name, type, description, sort_order, is_active, req.params.id]);
  res.json({ message: '更新成功' });
}));

zoneRouter.delete('/:id', requireRole('owner'), wrap(async (req, res) => {
  const devices = all('SELECT id FROM devices WHERE zone_id = ? AND is_active = 1', [req.params.id]);
  if (devices.length > 0) return res.status(400).json({ error: '该分区下还有设备，无法删除' });
  run('UPDATE zones SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ message: '删除成功' });
}));

// ==================== 设备管理 ====================
export const deviceRouter = Router();

deviceRouter.get('/', wrap(async (req, res) => {
  const devices = all(`SELECT d.*, z.name as zone_name,
    (SELECT s.id FROM sessions s WHERE s.device_id = d.id AND s.status = 'active' LIMIT 1) as active_session_id
    FROM devices d LEFT JOIN zones z ON d.zone_id = z.id WHERE d.is_active = 1 ORDER BY z.sort_order, d.name`);
  res.json(devices);
}));

deviceRouter.get('/status', wrap(async (req, res) => {
  const devices = all(`SELECT d.id, d.name, d.status, d.device_type, d.zone_id, z.name as zone_name,
    (SELECT s.id FROM sessions s WHERE s.device_id = d.id AND s.status = 'active' LIMIT 1) as active_session_id
    FROM devices d LEFT JOIN zones z ON d.zone_id = z.id WHERE d.is_active = 1 ORDER BY z.sort_order, d.name`);
  res.json(devices);
}));

deviceRouter.get('/by-token/:token', wrap(async (req, res) => {
  const device = get(`SELECT d.*, z.name as zone_name FROM devices d
    LEFT JOIN zones z ON d.zone_id = z.id WHERE d.qr_token = ? AND d.is_active = 1`, [req.params.token]);
  if (!device) return res.status(404).json({ error: '设备不存在' });

  const activeSession = get(`SELECT * FROM sessions WHERE device_id = ? AND status = 'active'`, [device.id]);
  res.json({ ...device, active_session: activeSession });
}));

deviceRouter.get('/:id', wrap(async (req, res) => {
  const device = get(`SELECT d.*, z.name as zone_name FROM devices d
    LEFT JOIN zones z ON d.zone_id = z.id WHERE d.id = ?`, [req.params.id]);
  if (!device) return res.status(404).json({ error: '设备不存在' });
  res.json(device);
}));

deviceRouter.post('/', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { zone_id, name, device_type, billing_mode, hourly_rate, session_rate, notes } = req.body;
  const qr_token = uuidv4().replace(/-/g, '').slice(0, 16);
  const result = run(`INSERT INTO devices (zone_id, name, device_type, billing_mode, hourly_rate, session_rate, qr_token, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [zone_id, name, device_type, billing_mode || 'both', hourly_rate || 0, session_rate || 0, qr_token, notes || '']);
  res.json({ id: result.lastInsertRowid, qr_token, message: '创建成功' });
}));

deviceRouter.put('/:id', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { zone_id, name, device_type, billing_mode, hourly_rate, session_rate, status, notes } = req.body;
  run(`UPDATE devices SET zone_id = COALESCE(?, zone_id), name = COALESCE(?, name),
       device_type = COALESCE(?, device_type), billing_mode = COALESCE(?, billing_mode),
       hourly_rate = COALESCE(?, hourly_rate), session_rate = COALESCE(?, session_rate),
       status = COALESCE(?, status), notes = COALESCE(?, notes),
       updated_at = datetime('now', 'localtime') WHERE id = ?`,
    [zone_id, name, device_type, billing_mode, hourly_rate, session_rate, status, notes, req.params.id]);
  res.json({ message: '更新成功' });
}));

deviceRouter.delete('/:id', requireRole('owner'), wrap(async (req, res) => {
  run('UPDATE devices SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ message: '删除成功' });
}));

deviceRouter.get('/:id/qrcode', wrap(async (req, res) => {
  const device = get('SELECT * FROM devices WHERE id = ?', [req.params.id]);
  if (!device) return res.status(404).json({ error: '设备不存在' });
  const dataUrl = await generateQRDataUrl(device.qr_token);
  res.json({ qr_token: device.qr_token, dataUrl, name: device.name });
}));

deviceRouter.post('/:id/toggle-maintenance', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const device = get('SELECT * FROM devices WHERE id = ?', [req.params.id]);
  if (!device) return res.status(404).json({ error: '设备不存在' });
  const newStatus = device.status === 'maintenance' ? 'available' : 'maintenance';
  run("UPDATE devices SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?", [newStatus, req.params.id]);
  res.json({ status: newStatus, message: newStatus === 'maintenance' ? '已设为维护' : '已恢复可用' });
}));

// ==================== 套餐管理 ====================
export const packageRouter = Router();

packageRouter.get('/', wrap(async (req, res) => {
  const { device_id } = req.query;
  let packages;
  if (device_id) {
    const device = get('SELECT * FROM devices WHERE id = ?', [device_id]);
    if (!device) return res.status(404).json({ error: '设备不存在' });
    packages = all(`SELECT * FROM billing_packages WHERE is_active = 1 AND
      (applicable_zone_id IS NULL OR applicable_zone_id = ?) AND
      (applicable_device_type IS NULL OR applicable_device_type = ?)
      ORDER BY sort_order`, [device.zone_id, device.device_type]);
  } else {
    packages = all('SELECT * FROM billing_packages WHERE is_active = 1 ORDER BY sort_order');
  }
  res.json(packages);
}));

packageRouter.post('/', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, type, duration_minutes, session_count, price, original_price, applicable_zone_id, applicable_device_type, member_only, member_price, description, sort_order } = req.body;
  const result = run(`INSERT INTO billing_packages (name, type, duration_minutes, session_count, price, original_price, applicable_zone_id, applicable_device_type, member_only, member_price, description, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [name, type, duration_minutes, session_count || 1, price, original_price, applicable_zone_id, applicable_device_type, member_only || 0, member_price, description || '', sort_order || 0]);
  res.json({ id: result.lastInsertRowid, message: '创建成功' });
}));

packageRouter.put('/:id', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, type, duration_minutes, session_count, price, original_price, applicable_zone_id, applicable_device_type, member_only, member_price, description, sort_order, is_active } = req.body;
  run(`UPDATE billing_packages SET name = COALESCE(?, name), type = COALESCE(?, type),
       duration_minutes = COALESCE(?, duration_minutes), session_count = COALESCE(?, session_count),
       price = COALESCE(?, price), original_price = COALESCE(?, original_price),
       applicable_zone_id = COALESCE(?, applicable_zone_id), applicable_device_type = COALESCE(?, applicable_device_type),
       member_only = COALESCE(?, member_only), member_price = COALESCE(?, member_price),
       description = COALESCE(?, description), sort_order = COALESCE(?, sort_order),
       is_active = COALESCE(?, is_active), updated_at = datetime('now', 'localtime') WHERE id = ?`,
    [name, type, duration_minutes, session_count, price, original_price, applicable_zone_id, applicable_device_type, member_only, member_price, description, sort_order, is_active, req.params.id]);
  res.json({ message: '更新成功' });
}));

packageRouter.delete('/:id', requireRole('owner'), wrap(async (req, res) => {
  run('UPDATE billing_packages SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ message: '删除成功' });
}));

// ==================== 商品管理 ====================
export const productRouter = Router();

productRouter.get('/', wrap(async (req, res) => {
  const products = all('SELECT * FROM products WHERE is_active = 1 ORDER BY sort_order');
  res.json(products);
}));

productRouter.post('/', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, category, price, cost_price, stock, image_url, sort_order } = req.body;
  const result = run(`INSERT INTO products (name, category, price, cost_price, stock, image_url, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)`, [name, category || 'other', price, cost_price || 0, stock ?? -1, image_url || '', sort_order || 0]);
  res.json({ id: result.lastInsertRowid, message: '创建成功' });
}));

productRouter.put('/:id', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, category, price, cost_price, stock, image_url, sort_order, is_active } = req.body;
  run(`UPDATE products SET name = COALESCE(?, name), category = COALESCE(?, category),
       price = COALESCE(?, price), cost_price = COALESCE(?, cost_price),
       stock = COALESCE(?, stock), image_url = COALESCE(?, image_url),
       sort_order = COALESCE(?, sort_order), is_active = COALESCE(?, is_active),
       updated_at = datetime('now', 'localtime') WHERE id = ?`,
    [name, category, price, cost_price, stock, image_url, sort_order, is_active, req.params.id]);
  res.json({ message: '更新成功' });
}));

productRouter.delete('/:id', requireRole('owner'), wrap(async (req, res) => {
  run('UPDATE products SET is_active = 0 WHERE id = ?', [req.params.id]);
  res.json({ message: '删除成功' });
}));

// ==================== 会话管理 ====================
export const sessionRouter = Router();

// 创建会话 (收银台)
sessionRouter.post('/', wrap(async (req, res) => {
  const { device_id, member_id, billing_mode, package_id, payment_method, points_to_use, coupon_id } = req.body;

  const device = get('SELECT * FROM devices WHERE id = ? AND is_active = 1', [device_id]);
  if (!device) return res.status(404).json({ error: '设备不存在' });
  if (device.status !== 'available') return res.status(400).json({ error: '设备当前不可用' });

  let planned_duration = null;
  let baseAmount = 0;

  if (package_id) {
    const pkg = get('SELECT * FROM billing_packages WHERE id = ?', [package_id]);
    if (!pkg) return res.status(404).json({ error: '套餐不存在' });
    planned_duration = pkg.duration_minutes;
    baseAmount = pkg.price;

    // 会员价
    if (member_id) {
      const member = get('SELECT * FROM members WHERE id = ?', [member_id]);
      if (member && pkg.member_price) baseAmount = pkg.member_price;
    }
  }

  const result = transaction(() => {
    const sessionResult = run(`INSERT INTO sessions (device_id, member_id, billing_mode, package_id, status, planned_duration, base_amount, payment_method, created_by)
      VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      [device_id, member_id, billing_mode || 'time', package_id, planned_duration, baseAmount, payment_method, req.user.id]);

    const sessionId = sessionResult.lastInsertRowid;

    // 如果是现金或余额直接支付，生成激活码
    if (payment_method === 'cash' || payment_method === 'balance') {
      if (payment_method === 'balance' && member_id) {
        payWithBalance(member_id, baseAmount, sessionId);
      } else {
        const payment = createPayment({ sessionId, memberId: member_id, amount: baseAmount, method: payment_method, description: '前台开台' });
        markPaymentPaid(payment.orderNo);
      }

      const { code } = generateActivationCode(device_id, sessionId, req.user.id);
      return { sessionId, code };
    }

    return { sessionId };
  });

  res.json(result);
}));

// 获取所有活跃会话
sessionRouter.get('/active', wrap(async (req, res) => {
  const sessions = all(`SELECT s.*, d.name as device_name, d.device_type, z.name as zone_name,
    m.nickname as member_name, m.phone as member_phone, m.tier as member_tier,
    bp.name as package_name
    FROM sessions s
    JOIN devices d ON s.device_id = d.id
    LEFT JOIN zones z ON d.zone_id = z.id
    LEFT JOIN members m ON s.member_id = m.id
    LEFT JOIN billing_packages bp ON s.package_id = bp.id
    WHERE s.status IN ('active', 'paused') ORDER BY s.start_time`);
  res.json(sessions);
}));

// 会话详情
sessionRouter.get('/:id', wrap(async (req, res) => {
  const session = get(`SELECT s.*, d.name as device_name, d.device_type, z.name as zone_name,
    m.nickname as member_name, m.phone as member_phone, bp.name as package_name
    FROM sessions s
    JOIN devices d ON s.device_id = d.id
    LEFT JOIN zones z ON d.zone_id = z.id
    LEFT JOIN members m ON s.member_id = m.id
    LEFT JOIN billing_packages bp ON s.package_id = bp.id
    WHERE s.id = ?`, [req.params.id]);
  if (!session) return res.status(404).json({ error: '会话不存在' });

  const items = all('SELECT * FROM session_items WHERE session_id = ?', [session.id]);
  res.json({ ...session, items });
}));

// 添加零售商品到会话
sessionRouter.put('/:id/add-item', wrap(async (req, res) => {
  const { product_id, quantity } = req.body;
  const session = get("SELECT * FROM sessions WHERE id = ? AND status IN ('active', 'paused')", [req.params.id]);
  if (!session) return res.status(400).json({ error: '会话不存在或已结束' });

  const product = get('SELECT * FROM products WHERE id = ?', [product_id]);
  if (!product) return res.status(404).json({ error: '商品不存在' });

  const amount = product.price * quantity;
  run(`INSERT INTO session_items (session_id, product_id, item_name, quantity, unit_price, amount, category)
       VALUES (?, ?, ?, ?, ?, ?, 'retail')`, [session.id, product_id, product.name, quantity, product.price, amount]);

  // 扣库存
  if (product.stock >= 0) {
    run('UPDATE products SET stock = stock - ? WHERE id = ?', [quantity, product_id]);
  }

  run('UPDATE sessions SET retail_amount = retail_amount + ?, updated_at = datetime("now", "localtime") WHERE id = ?',
    [amount, session.id]);

  res.json({ message: '添加成功', amount });
}));

// 暂停会话
sessionRouter.put('/:id/pause', wrap(async (req, res) => {
  run("UPDATE sessions SET status = 'paused', updated_at = datetime('now', 'localtime') WHERE id = ? AND status = 'active'",
    [req.params.id]);
  res.json({ message: '已暂停' });
}));

// 恢复会话
sessionRouter.put('/:id/resume', wrap(async (req, res) => {
  run("UPDATE sessions SET status = 'active', updated_at = datetime('now', 'localtime') WHERE id = ? AND status = 'paused'",
    [req.params.id]);
  res.json({ message: '已恢复' });
}));

// 结束会话并结算
sessionRouter.put('/:id/end', wrap(async (req, res) => {
  const session = get("SELECT * FROM sessions WHERE id = ? AND status IN ('active', 'paused')", [req.params.id]);
  if (!session) return res.status(400).json({ error: '会话不存在或已结束' });

  // 计算实际时长
  const startTime = new Date(session.start_time.replace(' ', 'T'));
  const now = new Date();
  const actualDuration = Math.ceil((now - startTime) / 60000); // 分钟

  run('UPDATE sessions SET actual_duration = ? WHERE id = ?', [actualDuration, session.id]);

  const { coupon_id, points_to_use } = req.body;
  const result = finalizeBilling(session.id, { memberCouponId: coupon_id, pointsToUse: points_to_use });

  res.json({ ...result, message: '结算完成' });
}));

// 为会话支付
sessionRouter.post('/:id/pay', wrap(async (req, res) => {
  const { method, points_to_use, coupon_id } = req.body;
  const session = get('SELECT * FROM sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: '会话不存在' });

  if (method === 'cash') {
    const payment = createPayment({ sessionId: session.id, memberId: session.member_id, amount: session.final_amount || session.base_amount, method: 'cash' });
    markPaymentPaid(payment.orderNo);
    return res.json({ orderNo: payment.orderNo, message: '支付成功' });
  }

  if (method === 'balance') {
    if (!session.member_id) return res.status(400).json({ error: '散客不能使用余额支付' });
    const result = payWithBalance(session.member_id, session.final_amount || session.base_amount, session.id);
    return res.json(result);
  }

  // 微信/支付宝
  const payment = createPayment({ sessionId: session.id, memberId: session.member_id, amount: session.final_amount || session.base_amount, method });
  res.json({ orderNo: payment.orderNo, message: '请使用手机扫码支付' });
}));

// 历史会话
sessionRouter.get('/history/list', wrap(async (req, res) => {
  const { date, device_id, member_id, status, page = 1, limit = 20 } = req.query;
  let sql = `SELECT s.*, d.name as device_name, z.name as zone_name, m.nickname as member_name
    FROM sessions s JOIN devices d ON s.device_id = d.id
    LEFT JOIN zones z ON d.zone_id = z.id LEFT JOIN members m ON s.member_id = m.id WHERE 1=1`;
  const params = [];

  if (date) { sql += ` AND date(s.created_at) = ?`; params.push(date); }
  if (device_id) { sql += ` AND s.device_id = ?`; params.push(device_id); }
  if (member_id) { sql += ` AND s.member_id = ?`; params.push(member_id); }
  if (status) { sql += ` AND s.status = ?`; params.push(status); }

  sql += ' ORDER BY s.created_at DESC LIMIT ? OFFSET ?';
  params.push(Number(limit), (Number(page) - 1) * Number(limit));

  const sessions = all(sql, params);
  const totalSql = sql.replace(/SELECT .+? FROM/, 'SELECT COUNT(*) as total FROM').replace(/ LIMIT .+/, '');
  const totalResult = get(totalSql, params.slice(0, -2));

  res.json({ data: sessions, total: totalResult?.total || sessions.length });
}));

// ==================== 激活码 ====================
export const activationRouter = Router();

activationRouter.post('/generate', wrap(async (req, res) => {
  const { device_id, session_id } = req.body;
  const result = generateActivationCode(device_id, session_id, req.user.id);
  res.json(result);
}));

activationRouter.post('/verify', wrap(async (req, res) => {
  const { code, qr_token } = req.body;
  const result = verifyActivationCode(code, qr_token);
  res.json(result);
}));

activationRouter.get('/status/:code', wrap(async (req, res) => {
  const ac = get(`SELECT ac.*, s.status as session_status, d.name as device_name
    FROM activation_codes ac
    JOIN sessions s ON ac.session_id = s.id
    JOIN devices d ON ac.device_id = d.id
    WHERE ac.code = ?`, [req.params.code]);
  res.json(ac);
}));

// ==================== 支付 ====================
export const paymentRouter = Router();

paymentRouter.post('/create', wrap(async (req, res) => {
  const { session_id, method, member_id } = req.body;
  const session = get('SELECT * FROM sessions WHERE id = ?', [session_id]);
  if (!session) return res.status(404).json({ error: '会话不存在' });

  const amount = session.final_amount || session.base_amount;
  const payment = createPayment({ sessionId: session_id, memberId: member_id, amount, method });
  res.json(payment);
}));

paymentRouter.post('/wechat/notify', wrap(async (req, res) => {
  // TODO: 验证微信签名并处理回调
  res.json({ code: 'SUCCESS' });
}));

paymentRouter.post('/alipay/notify', wrap(async (req, res) => {
  // TODO: 验证支付宝签名并处理回调
  res.json({ success: true });
}));

paymentRouter.get('/status/:orderNo', wrap(async (req, res) => {
  const payment = get('SELECT * FROM payments WHERE order_no = ?', [req.params.orderNo]);
  res.json(payment);
}));

paymentRouter.get('/daily-summary', wrap(async (req, res) => {
  const { date } = req.query;
  const targetDate = date || new Date().toISOString().slice(0, 10);

  const summary = all(`SELECT method, status, COUNT(*) as count, SUM(amount) as total
    FROM payments WHERE date(created_at) = ? GROUP BY method, status`, [targetDate]);
  res.json(summary);
}));

// ==================== 会员管理 (前台) ====================
export const memberRouter = Router();

memberRouter.get('/', wrap(async (req, res) => {
  const { search, page = 1, limit = 20 } = req.query;
  let sql = 'SELECT id, phone, nickname, balance, points, tier, total_spent, status, created_at FROM members WHERE 1=1';
  const params = [];
  if (search) {
    sql += ' AND (phone LIKE ? OR nickname LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(Number(limit), (Number(page) - 1) * Number(limit));
  const members = all(sql, params);
  res.json(members);
}));

memberRouter.get('/:id', wrap(async (req, res) => {
  const member = get(`SELECT id, phone, nickname, avatar_url, balance, points, tier, total_spent, status, created_at
    FROM members WHERE id = ?`, [req.params.id]);
  if (!member) return res.status(404).json({ error: '会员不存在' });

  const coupons = all(`SELECT mc.*, c.name as coupon_name, c.type as coupon_type, c.discount_value
    FROM member_coupons mc JOIN coupons c ON mc.coupon_id = c.id
    WHERE mc.member_id = ? AND mc.status = 'unused' AND mc.expires_at > datetime('now', 'localtime')`, [member.id]);

  res.json({ ...member, coupons });
}));

memberRouter.post('/:id/recharge', wrap(async (req, res) => {
  const { amount, bonus_amount = 0, payment_method } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: '请输入有效金额' });

  transaction(() => {
    run('UPDATE members SET balance = balance + ?, updated_at = datetime("now", "localtime") WHERE id = ?',
      [amount + bonus_amount, req.params.id]);

    run(`INSERT INTO member_recharges (member_id, amount, bonus_amount, payment_method) VALUES (?, ?, ?, ?)`,
      [req.params.id, amount, bonus_amount, payment_method || 'cash']);
  });

  res.json({ message: '充值成功' });
}));

memberRouter.put('/:id/adjust-balance', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { amount, reason } = req.body;
  run('UPDATE members SET balance = balance + ?, updated_at = datetime("now", "localtime") WHERE id = ?',
    [amount, req.params.id]);
  res.json({ message: '余额调整成功' });
}));

memberRouter.put('/:id/adjust-points', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { points, reason } = req.body;
  const member = get('SELECT * FROM members WHERE id = ?', [req.params.id]);
  run('UPDATE members SET points = points + ?, updated_at = datetime("now", "localtime") WHERE id = ?',
    [points, req.params.id]);
  run(`INSERT INTO points_transactions (member_id, type, points, balance_after, source) VALUES (?, 'adjust', ?, ?, ?)`,
    [req.params.id, points, member.points + points, reason || '管理员调整']);
  res.json({ message: '积分调整成功' });
}));

memberRouter.put('/:id/freeze', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const member = get('SELECT * FROM members WHERE id = ?', [req.params.id]);
  const newStatus = member.status === 'frozen' ? 'active' : 'frozen';
  run("UPDATE members SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?", [newStatus, req.params.id]);
  res.json({ status: newStatus, message: newStatus === 'frozen' ? '已冻结' : '已解冻' });
}));

// ==================== 会员自助 (手机端) ====================
export const memberSelfRouter = Router();

memberSelfRouter.post('/recharge', memberAuthMiddleware, wrap(async (req, res) => {
  const { amount, payment_method } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: '请输入有效金额' });

  // 充值奖励
  let bonus = 0;
  if (amount >= 500) bonus = amount * 0.15;
  else if (amount >= 200) bonus = amount * 0.1;
  else if (amount >= 100) bonus = amount * 0.05;

  if (payment_method === 'balance' || payment_method === 'cash') {
    transaction(() => {
      run('UPDATE members SET balance = balance + ?, updated_at = datetime("now", "localtime") WHERE id = ?',
        [amount + bonus, req.member.id]);
      run(`INSERT INTO member_recharges (member_id, amount, bonus_amount, payment_method) VALUES (?, ?, ?, ?)`,
        [req.member.id, amount, bonus, payment_method]);
    });
    return res.json({ message: '充值成功', bonus });
  }

  // 在线支付
  const payment = createPayment({ memberId: req.member.id, amount, method: payment_method, description: '会员充值' });
  res.json({ orderNo: payment.orderNo, bonus });
}));

memberSelfRouter.get('/points', memberAuthMiddleware, wrap(async (req, res) => {
  const transactions = all(`SELECT * FROM points_transactions WHERE member_id = ? ORDER BY created_at DESC LIMIT 50`, [req.member.id]);
  res.json(transactions);
}));

memberSelfRouter.post('/check-in', memberAuthMiddleware, wrap(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const existing = get('SELECT id FROM check_ins WHERE member_id = ? AND check_in_date = ?', [req.member.id, today]);
  if (existing) return res.status(400).json({ error: '今日已签到' });

  // 计算连续签到天数
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const lastCheckin = get('SELECT consecutive_days FROM check_ins WHERE member_id = ? AND check_in_date = ?', [req.member.id, yesterday]);
  const consecutiveDays = (lastCheckin?.consecutive_days || 0) + 1;
  const pointsEarned = getCheckinReward(consecutiveDays);

  transaction(() => {
    run('INSERT INTO check_ins (member_id, check_in_date, points_earned, consecutive_days) VALUES (?, ?, ?, ?)',
      [req.member.id, today, pointsEarned, consecutiveDays]);

    const member = get('SELECT points FROM members WHERE id = ?', [req.member.id]);
    run('UPDATE members SET points = points + ?, updated_at = datetime("now", "localtime") WHERE id = ?',
      [pointsEarned, req.member.id]);

    run(`INSERT INTO points_transactions (member_id, type, points, balance_after, source) VALUES (?, 'earn', ?, ?, '签到奖励(连续${consecutiveDays}天)')`,
      [req.member.id, pointsEarned, member.points + pointsEarned]);
  });

  res.json({ pointsEarned, consecutiveDays, message: `签到成功！获得${pointsEarned}积分` });
}));

memberSelfRouter.get('/coupons', memberAuthMiddleware, wrap(async (req, res) => {
  const { status = 'unused' } = req.query;
  const coupons = all(`SELECT mc.*, c.name, c.type, c.discount_value, c.min_amount, c.description
    FROM member_coupons mc JOIN coupons c ON mc.coupon_id = c.id
    WHERE mc.member_id = ? AND mc.status = ? ORDER BY mc.expires_at`, [req.member.id, status]);
  res.json(coupons);
}));

memberSelfRouter.post('/coupons/claim/:couponId', memberAuthMiddleware, wrap(async (req, res) => {
  const coupon = get('SELECT * FROM coupons WHERE id = ? AND is_active = 1', [req.params.couponId]);
  if (!coupon) return res.status(404).json({ error: '优惠券不存在' });
  if (coupon.total_quantity > 0 && coupon.issued_count >= coupon.total_quantity) return res.status(400).json({ error: '优惠券已领完' });

  run(`INSERT INTO member_coupons (member_id, coupon_id, expires_at) VALUES (?, ?, datetime('now', 'localtime', '+${coupon.valid_days} days'))`,
    [req.member.id, coupon.id]);
  run('UPDATE coupons SET issued_count = issued_count + 1 WHERE id = ?', [coupon.id]);
  res.json({ message: '领取成功' });
}));

memberSelfRouter.get('/orders', memberAuthMiddleware, wrap(async (req, res) => {
  const sessions = all(`SELECT s.*, d.name as device_name, p.order_no, p.method as pay_method
    FROM sessions s JOIN devices d ON s.device_id = d.id
    LEFT JOIN payments p ON p.session_id = s.id AND p.status = 'paid'
    WHERE s.member_id = ? ORDER BY s.created_at DESC LIMIT 50`, [req.member.id]);
  res.json(sessions);
}));

// ==================== 优惠券管理 ====================
export const couponRouter = Router();

couponRouter.get('/', wrap(async (req, res) => {
  const coupons = all('SELECT * FROM coupons ORDER BY created_at DESC');
  res.json(coupons);
}));

couponRouter.post('/', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, type, discount_value, min_amount, applicable_zones, applicable_devices, total_quantity, valid_days, start_date, end_date, description } = req.body;
  const result = run(`INSERT INTO coupons (name, type, discount_value, min_amount, applicable_zones, applicable_devices, total_quantity, valid_days, start_date, end_date, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [name, type, discount_value, min_amount || 0, applicable_zones, applicable_devices, total_quantity ?? -1, valid_days || 30, start_date, end_date, description || '']);
  res.json({ id: result.lastInsertRowid, message: '创建成功' });
}));

couponRouter.put('/:id', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { name, type, discount_value, min_amount, total_quantity, valid_days, start_date, end_date, description, is_active } = req.body;
  run(`UPDATE coupons SET name = COALESCE(?, name), type = COALESCE(?, type), discount_value = COALESCE(?, discount_value),
       min_amount = COALESCE(?, min_amount), total_quantity = COALESCE(?, total_quantity),
       valid_days = COALESCE(?, valid_days), start_date = COALESCE(?, start_date), end_date = COALESCE(?, end_date),
       description = COALESCE(?, description), is_active = COALESCE(?, is_active),
       updated_at = datetime('now', 'localtime') WHERE id = ?`,
    [name, type, discount_value, min_amount, total_quantity, valid_days, start_date, end_date, description, is_active, req.params.id]);
  res.json({ message: '更新成功' });
}));

couponRouter.post('/:id/issue', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { member_ids } = req.body;
  const coupon = get('SELECT * FROM coupons WHERE id = ?', [req.params.id]);
  if (!coupon) return res.status(404).json({ error: '优惠券不存在' });

  transaction(() => {
    for (const mid of member_ids) {
      run(`INSERT INTO member_coupons (member_id, coupon_id, expires_at) VALUES (?, ?, datetime('now', 'localtime', '+${coupon.valid_days} days'))`,
        [mid, coupon.id]);
    }
    run('UPDATE coupons SET issued_count = issued_count + ? WHERE id = ?', [member_ids.length, coupon.id]);
  });
  res.json({ message: `已发放给${member_ids.length}位会员` });
}));

// ==================== 员工管理 ====================
export const staffRouter = Router();

staffRouter.get('/', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const staff = all('SELECT id, username, display_name, role, is_active, created_at FROM users ORDER BY id');
  res.json(staff);
}));

staffRouter.post('/', requireRole('owner'), wrap(async (req, res) => {
  const bcrypt = await import('bcryptjs');
  const { username, password, display_name, role } = req.body;
  const hash = bcrypt.hashSync(password || '123456', 10);
  const result = run('INSERT INTO users (username, password_hash, display_name, role) VALUES (?, ?, ?, ?)',
    [username, hash, display_name || username, role || 'cashier']);
  res.json({ id: result.lastInsertRowid, message: '创建成功' });
}));

staffRouter.put('/:id', requireRole('owner'), wrap(async (req, res) => {
  const bcrypt = await import('bcryptjs');
  const { display_name, role, is_active, password } = req.body;
  if (password) {
    const hash = bcrypt.hashSync(password, 10);
    run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.params.id]);
  }
  run(`UPDATE users SET display_name = COALESCE(?, display_name), role = COALESCE(?, role),
       is_active = COALESCE(?, is_active), updated_at = datetime('now', 'localtime') WHERE id = ?`,
    [display_name, role, is_active, req.params.id]);
  res.json({ message: '更新成功' });
}));

// ==================== 零售 ====================
export const retailRouter = Router();

retailRouter.post('/', wrap(async (req, res) => {
  const { items, payment_method } = req.body;
  if (!items?.length) return res.status(400).json({ error: '请选择商品' });

  const result = transaction(() => {
    let totalAmount = 0;
    const resolvedItems = items.map(item => {
      const product = get('SELECT * FROM products WHERE id = ?', [item.product_id]);
      if (!product) throw new Error(`商品 ${item.product_id} 不存在`);
      const amount = product.price * item.quantity;
      totalAmount += amount;
      if (product.stock >= 0) {
        run('UPDATE products SET stock = stock - ? WHERE id = ?', [item.quantity, product.id]);
      }
      return { ...item, product_name: product.name, unit_price: product.price, amount };
    });

    const saleResult = run('INSERT INTO retail_sales (payment_method, total_amount, created_by) VALUES (?, ?, ?)',
      [payment_method, totalAmount, req.user?.id]);

    for (const item of resolvedItems) {
      run('INSERT INTO retail_sale_items (sale_id, product_id, product_name, quantity, unit_price, amount) VALUES (?, ?, ?, ?, ?, ?)',
        [saleResult.lastInsertRowid, item.product_id, item.product_name, item.quantity, item.unit_price, item.amount]);
    }

    return { saleId: saleResult.lastInsertRowid, totalAmount };
  });

  res.json(result);
}));

retailRouter.get('/', wrap(async (req, res) => {
  const sales = all('SELECT * FROM retail_sales ORDER BY created_at DESC LIMIT 50');
  res.json(sales);
}));

// ==================== 交班 ====================
export const shiftRouter = Router();

shiftRouter.post('/open', wrap(async (req, res) => {
  // 关闭之前的班次
  run("UPDATE shift_reports SET status = 'closed', shift_end = datetime('now', 'localtime') WHERE staff_id = ? AND status = 'open'",
    [req.user.id]);

  const result = run(`INSERT INTO shift_reports (staff_id, shift_start, status) VALUES (?, datetime('now', 'localtime'), 'open')`,
    [req.user.id]);
  res.json({ id: result.lastInsertRowid, message: '已开班' });
}));

shiftRouter.post('/close', wrap(async (req, res) => {
  const shift = get("SELECT * FROM shift_reports WHERE staff_id = ? AND status = 'open'", [req.user.id]);
  if (!shift) return res.status(400).json({ error: '没有进行中的班次' });

  // 统计班次数据
  const payments = all(`SELECT method, SUM(amount) as total FROM payments
    WHERE status = 'paid' AND pay_time >= ? GROUP BY method`, [shift.shift_start]);

  let cashAmount = 0, wechatAmount = 0, alipayAmount = 0;
  payments.forEach(p => {
    if (p.method === 'cash') cashAmount = p.total;
    else if (p.method === 'wechat') wechatAmount = p.total;
    else if (p.method === 'alipay') alipayAmount = p.total;
  });

  const sessionCount = get(`SELECT COUNT(*) as count FROM sessions WHERE created_by = ? AND created_at >= ?`,
    [req.user.id, shift.shift_start])?.count || 0;

  const retailTotal = get(`SELECT COALESCE(SUM(total_amount), 0) as total FROM retail_sales WHERE created_by = ? AND created_at >= ?`,
    [req.user.id, shift.shift_start])?.total || 0;

  run(`UPDATE shift_reports SET shift_end = datetime('now', 'localtime'), status = 'closed',
       cash_amount = ?, wechat_amount = ?, alipay_amount = ?, total_sessions = ?, total_retail_sales = ?
       WHERE id = ?`, [cashAmount, wechatAmount, alipayAmount, sessionCount, retailTotal, shift.id]);

  res.json({ message: '已交班', cashAmount, wechatAmount, alipayAmount, sessionCount, retailTotal });
}));

shiftRouter.get('/', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const shifts = all(`SELECT sr.*, u.display_name as staff_name FROM shift_reports sr
    JOIN users u ON sr.staff_id = u.id ORDER BY sr.created_at DESC LIMIT 50`);
  res.json(shifts);
}));

shiftRouter.put('/:id/verify', requireRole('owner', 'manager'), wrap(async (req, res) => {
  run("UPDATE shift_reports SET status = 'verified', verified_by = ? WHERE id = ?", [req.user.id, req.params.id]);
  res.json({ message: '已审核' });
}));

// ==================== 报表 ====================
export const reportRouter = Router();

reportRouter.get('/dashboard', wrap(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const todayRevenue = get(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'paid' AND date(pay_time) = ?`, [today])?.total || 0;
  const activeSessions = get(`SELECT COUNT(*) as count FROM sessions WHERE status = 'active'`)?.count || 0;
  const availableDevices = get(`SELECT COUNT(*) as count FROM devices WHERE status = 'available' AND is_active = 1`)?.count || 0;
  const totalDevices = get(`SELECT COUNT(*) as count FROM devices WHERE is_active = 1`)?.count || 0;
  const todayMembers = get(`SELECT COUNT(*) as count FROM members WHERE date(created_at) = ?`, [today])?.count || 0;
  const todaySessions = get(`SELECT COUNT(*) as count FROM sessions WHERE date(created_at) = ?`, [today])?.count || 0;

  // 最近7天收入趋势
  const revenueTrend = all(`SELECT date(pay_time) as date, SUM(amount) as total
    FROM payments WHERE status = 'paid' AND pay_time >= date('now', '-7 days')
    GROUP BY date(pay_time) ORDER BY date`);

  // 今日支付方式分布
  const paymentDist = all(`SELECT method, COUNT(*) as count, SUM(amount) as total
    FROM payments WHERE status = 'paid' AND date(pay_time) = ? GROUP BY method`, [today]);

  res.json({
    todayRevenue, activeSessions, availableDevices, totalDevices, todayMembers, todaySessions,
    revenueTrend, paymentDist,
  });
}));

reportRouter.get('/revenue', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const { start_date, end_date, group_by = 'day' } = req.query;
  const startDate = start_date || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const endDate = end_date || new Date().toISOString().slice(0, 10);

  let groupExpr = 'date(pay_time)';
  if (group_by === 'month') groupExpr = "strftime('%Y-%m', pay_time)";
  if (group_by === 'week') groupExpr = "strftime('%Y-W%W', pay_time)";

  const data = all(`SELECT ${groupExpr} as period, SUM(amount) as total, COUNT(*) as count
    FROM payments WHERE status = 'paid' AND date(pay_time) BETWEEN ? AND ?
    GROUP BY ${groupExpr} ORDER BY period`, [startDate, endDate]);

  res.json(data);
}));

reportRouter.get('/device-utilization', requireRole('owner', 'manager'), wrap(async (req, res) => {
  const data = all(`SELECT d.id, d.name, d.device_type, z.name as zone_name,
    COUNT(s.id) as total_sessions,
    COALESCE(SUM(s.actual_duration), 0) as total_minutes,
    COALESCE(SUM(s.final_amount), 0) as total_revenue
    FROM devices d LEFT JOIN zones z ON d.zone_id = z.id
    LEFT JOIN sessions s ON s.device_id = d.id AND s.status = 'completed'
    AND date(s.created_at) >= date('now', '-30 days')
    WHERE d.is_active = 1 GROUP BY d.id ORDER BY total_revenue DESC`);
  res.json(data);
}));
