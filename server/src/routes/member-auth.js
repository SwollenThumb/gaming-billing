import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { run, get, all } from '../db/index.js';
import { generateMemberToken, memberAuthMiddleware, wrap } from '../middleware/auth.js';

const router = Router();

// 发送验证码 (开发阶段模拟)
router.post('/send-code', wrap(async (req, res) => {
  const { phone } = req.body;
  if (!phone || !/^1\d{10}$/.test(phone)) return res.status(400).json({ error: '请输入正确的手机号' });

  // 频率限制: 60秒内不能重复发送
  const recent = get(`SELECT id FROM sms_codes WHERE phone = ? AND created_at > datetime('now', 'localtime', '-1 minute')`, [phone]);
  if (recent) return res.status(429).json({ error: '发送过于频繁，请60秒后重试' });

  const code = String(Math.floor(100000 + Math.random() * 900000));

  run(`INSERT INTO sms_codes (phone, code, purpose, expires_at)
       VALUES (?, ?, 'login', datetime('now', 'localtime', '+5 minutes'))`, [phone, code]);

  // 开发阶段: 直接返回验证码 (生产环境替换为真实短信发送)
  console.log(`[SMS] 手机号: ${phone}, 验证码: ${code}`);
  res.json({ message: '验证码已发送', code }); // 开发阶段返回code，生产环境移除
}));

// 手机号+验证码 登录/注册
router.post('/login', wrap(async (req, res) => {
  const { phone, code } = req.body;
  if (!phone || !code) return res.status(400).json({ error: '请输入手机号和验证码' });

  const smsCode = get(`SELECT * FROM sms_codes WHERE phone = ? AND code = ? AND used = 0
    AND expires_at > datetime('now', 'localtime') ORDER BY id DESC LIMIT 1`, [phone, code]);
  if (!smsCode) return res.status(400).json({ error: '验证码无效或已过期' });

  run('UPDATE sms_codes SET used = 1 WHERE id = ?', [smsCode.id]);

  let member = get('SELECT * FROM members WHERE phone = ?', [phone]);
  if (!member) {
    // 自动注册
    run(`INSERT INTO members (phone, nickname) VALUES (?, ?)`, [phone, `用户${phone.slice(-4)}`]);
    member = get('SELECT * FROM members WHERE phone = ?', [phone]);
  }

  if (member.status !== 'active') return res.status(403).json({ error: '账户已冻结' });

  const token = generateMemberToken(member);
  res.json({
    token,
    member: {
      id: member.id, phone: member.phone, nickname: member.nickname,
      balance: member.balance, points: member.points, tier: member.tier,
    },
  });
}));

// 手机号+密码登录
router.post('/login-password', wrap(async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) return res.status(400).json({ error: '请输入手机号和密码' });

  const member = get('SELECT * FROM members WHERE phone = ?', [phone]);
  if (!member || !member.password_hash) return res.status(401).json({ error: '手机号或密码错误' });
  if (!bcrypt.compareSync(password, member.password_hash)) return res.status(401).json({ error: '手机号或密码错误' });
  if (member.status !== 'active') return res.status(403).json({ error: '账户已冻结' });

  const token = generateMemberToken(member);
  res.json({
    token,
    member: {
      id: member.id, phone: member.phone, nickname: member.nickname,
      balance: member.balance, points: member.points, tier: member.tier,
    },
  });
}));

// 当前会员信息
router.get('/me', memberAuthMiddleware, wrap(async (req, res) => {
  const member = get(`SELECT id, phone, nickname, avatar_url, balance, points, tier, total_spent, status
    FROM members WHERE id = ?`, [req.member.id]);
  res.json(member);
}));

// 更新资料
router.put('/profile', memberAuthMiddleware, wrap(async (req, res) => {
  const { nickname, avatar_url } = req.body;
  run(`UPDATE members SET nickname = COALESCE(?, nickname), avatar_url = COALESCE(?, avatar_url),
       updated_at = datetime('now', 'localtime') WHERE id = ?`, [nickname, avatar_url, req.member.id]);
  res.json({ message: '更新成功' });
}));

// 设置密码
router.put('/password', memberAuthMiddleware, wrap(async (req, res) => {
  const { password } = req.body;
  if (!password || password.length < 6) return res.status(400).json({ error: '密码至少6位' });
  const hash = bcrypt.hashSync(password, 10);
  run('UPDATE members SET password_hash = ?, updated_at = datetime("now", "localtime") WHERE id = ?', [hash, req.member.id]);
  res.json({ message: '密码设置成功' });
}));

export default router;
