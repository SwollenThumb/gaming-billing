import { run, get } from '../db/index.js';

// 生成订单号 GB + 日期 + 6位序号
export function generateOrderNo() {
  const date = new Date();
  const dateStr = date.getFullYear().toString() +
    String(date.getMonth() + 1).padStart(2, '0') +
    String(date.getDate()).padStart(2, '0');

  // 查今日最大序号
  const last = get(
    `SELECT order_no FROM payments WHERE order_no LIKE ? ORDER BY id DESC LIMIT 1`,
    [`GB${dateStr}%`]
  );

  let seq = 1;
  if (last) {
    const lastSeq = parseInt(last.order_no.slice(-6));
    if (!isNaN(lastSeq)) seq = lastSeq + 1;
  }

  return `GB${dateStr}${String(seq).padStart(6, '0')}`;
}

// 创建支付订单
export function createPayment({ sessionId, memberId, amount, method, description = '' }) {
  const orderNo = generateOrderNo();

  run(`INSERT INTO payments (order_no, session_id, member_id, amount, method, status, description)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    [orderNo, sessionId, memberId, amount, method, description]);

  return { orderNo, amount, method };
}

// 标记支付成功
export function markPaymentPaid(orderNo, tradeNo = null) {
  const payment = get('SELECT * FROM payments WHERE order_no = ?', [orderNo]);
  if (!payment) throw new Error('订单不存在');
  if (payment.status === 'paid') return payment; // 幂等

  run(`UPDATE payments SET status = 'paid', trade_no = ?, pay_time = datetime('now', 'localtime')
       WHERE order_no = ?`, [tradeNo, orderNo]);

  // 更新会话支付状态
  if (payment.session_id) {
    run(`UPDATE sessions SET payment_method = ?, payment_status = 'paid', updated_at = datetime('now', 'localtime')
         WHERE id = ?`, [payment.method, payment.session_id]);

    // 如果是预付费，自动激活设备
    const session = get('SELECT * FROM sessions WHERE id = ?', [payment.session_id]);
    if (session && session.status === 'pending' && !session.activated_by_code) {
      run(`UPDATE sessions SET status = 'active', start_time = datetime('now', 'localtime'),
           updated_at = datetime('now', 'localtime') WHERE id = ?`, [payment.session_id]);
      run("UPDATE devices SET status = 'active', updated_at = datetime('now', 'localtime') WHERE id = ?",
        [session.device_id]);
    }
  }

  return get('SELECT * FROM payments WHERE order_no = ?', [orderNo]);
}

// 余额支付
export function payWithBalance(memberId, amount, sessionId) {
  const member = get('SELECT * FROM members WHERE id = ?', [memberId]);
  if (!member) throw new Error('会员不存在');
  if (member.balance < amount) throw new Error('余额不足');

  const orderNo = generateOrderNo();

  run('UPDATE members SET balance = balance - ? WHERE id = ?', [amount, memberId]);

  run(`INSERT INTO payments (order_no, session_id, member_id, amount, method, status, pay_time, description)
       VALUES (?, ?, ?, ?, 'balance', 'paid', datetime('now', 'localtime'), '余额支付')`,
    [orderNo, sessionId, memberId, amount]);

  // 更新会话
  if (sessionId) {
    run(`UPDATE sessions SET payment_method = 'balance', payment_status = 'paid',
         updated_at = datetime('now', 'localtime') WHERE id = ?`, [sessionId]);

    const session = get('SELECT * FROM sessions WHERE id = ?', [sessionId]);
    if (session && session.status === 'pending') {
      run(`UPDATE sessions SET status = 'active', start_time = datetime('now', 'localtime'),
           updated_at = datetime('now', 'localtime') WHERE id = ?`, [sessionId]);
      run("UPDATE devices SET status = 'active', updated_at = datetime('now', 'localtime') WHERE id = ?",
        [session.device_id]);
    }
  }

  return { orderNo, amount, method: 'balance' };
}

// 微信支付配置(预留)
const WECHAT_CONFIG = {
  appId: process.env.WECHAT_APP_ID || '',
  mchId: process.env.WECHAT_MCH_ID || '',
  apiV3Key: process.env.WECHAT_API_V3_KEY || '',
  serialNo: process.env.WECHAT_SERIAL_NO || '',
  privateKey: process.env.WECHAT_PRIVATE_KEY || '',
  notifyUrl: process.env.WECHAT_NOTIFY_URL || '',
};

// 支付宝配置(预留)
const ALIPAY_CONFIG = {
  appId: process.env.ALIPAY_APP_ID || '',
  privateKey: process.env.ALIPAY_PRIVATE_KEY || '',
  publicKey: process.env.ALIPAY_PUBLIC_KEY || '',
  notifyUrl: process.env.ALIPAY_NOTIFY_URL || '',
  returnUrl: process.env.ALIPAY_RETURN_URL || '',
};

// 创建微信支付订单 (预留接口)
export async function createWechatOrder(orderNo, amount, description, openId) {
  // TODO: 对接微信支付 API
  // JSAPI: wx.pay/unifiedorder (手机端)
  // Native: alipay.trade.precreate (收银台扫码)
  throw new Error('微信支付暂未配置，请使用现金或余额支付');
}

// 创建支付宝订单 (预留接口)
export async function createAlipayOrder(orderNo, amount, description) {
  // TODO: 对接支付宝 API
  // WAP: alipay.trade.wap.pay (手机端)
  // Precreate: alipay.trade.precreate (收银台扫码)
  throw new Error('支付宝暂未配置，请使用现金或余额支付');
}

// 验证微信支付回调签名 (预留)
export function verifyWechatNotify(headers, body) {
  // TODO: 验证微信回调签名
  return true;
}

// 验证支付宝回调签名 (预留)
export function verifyAlipayNotify(params) {
  // TODO: 验证支付宝回调签名
  return true;
}
