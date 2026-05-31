import express from 'express';
import cors from 'cors';
import { initDB } from './db/index.js';
import { authMiddleware } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import memberAuthRoutes from './routes/member-auth.js';
import {
  zoneRouter, deviceRouter, packageRouter, productRouter,
  sessionRouter, activationRouter, paymentRouter,
  memberRouter, memberSelfRouter, couponRouter,
  staffRouter, retailRouter, shiftRouter, reportRouter,
} from './routes/index.js';

const app = express();
const PORT = process.env.PORT || 3001;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 公开路由
app.use('/api/auth', authRoutes);
app.use('/api/member-auth', memberAuthRoutes);

// 支付回调 (无需认证)
app.post('/api/payment/wechat/notify', async (req, res) => {
  res.json({ code: 'SUCCESS' });
});
app.post('/api/payment/alipay/notify', async (req, res) => {
  res.json({ success: true });
});

// 手机扫码端 - 设备查询 (公开)
app.use('/api/devices/by-token', (req, res, next) => {
  // 设备token查询是公开的
  next();
});

// 激活码验证 (公开 - 手机端使用)
app.post('/api/activation/verify', async (req, res, next) => {
  // 直接处理，不走 authMiddleware
  try {
    const { verifyActivationCode } = await import('./services/activation.js');
    const { code, qr_token } = req.body;
    const result = verifyActivationCode(code, qr_token);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.get('/api/activation/status/:code', async (req, res, next) => {
  try {
    const { get } = await import('./db/index.js');
    const ac = get(`SELECT ac.*, s.status as session_status, d.name as device_name
      FROM activation_codes ac JOIN sessions s ON ac.session_id = s.id
      JOIN devices d ON ac.device_id = d.id WHERE ac.code = ?`, [req.params.code]);
    res.json(ac);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 需要员工认证的路由
app.use('/api/zones', authMiddleware, zoneRouter);
app.use('/api/devices', authMiddleware, deviceRouter);
app.use('/api/packages', authMiddleware, packageRouter);
app.use('/api/products', authMiddleware, productRouter);
app.use('/api/sessions', authMiddleware, sessionRouter);
app.use('/api/activation', authMiddleware, activationRouter);
app.use('/api/members', authMiddleware, memberRouter);
app.use('/api/coupons', authMiddleware, couponRouter);
app.use('/api/staff', authMiddleware, staffRouter);
app.use('/api/retail', authMiddleware, retailRouter);
app.use('/api/shifts', authMiddleware, shiftRouter);
app.use('/api/reports', authMiddleware, reportRouter);
app.use('/api/payment', authMiddleware, paymentRouter);

// 会员自助路由
app.use('/api/member', memberSelfRouter);

// 错误处理
app.use((err, req, res, next) => {
  console.error('[Error]', err.message || err, err.stack);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

// 启动
async function start() {
  await initDB();
  console.log('[DB] 数据库初始化完成');

  app.listen(PORT, () => {
    console.log(`[Server] 服务器运行在 http://localhost:${PORT}`);
    console.log(`[Server] 默认管理员: admin / admin123`);
  });
}

start().catch(err => {
  console.error('[Fatal]', err);
  process.exit(1);
});
