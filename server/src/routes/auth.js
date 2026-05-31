import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { run, get } from '../db/index.js';
import { generateStaffToken, verifyToken, authMiddleware, wrap } from '../middleware/auth.js';

const router = Router();

// 员工登录
router.post('/login', wrap(async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: '请输入用户名和密码' });

  const user = get('SELECT * FROM users WHERE username = ? AND is_active = 1', [username]);
  if (!user) return res.status(401).json({ error: '用户名或密码错误' });

  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = generateStaffToken(user);
  res.json({
    token,
    user: { id: user.id, username: user.username, displayName: user.display_name, role: user.role },
  });
}));

// 刷新token
router.post('/refresh', wrap(async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: '未登录' });
  try {
    const decoded = verifyToken(authHeader.replace('Bearer ', ''));
    const user = get('SELECT * FROM users WHERE id = ? AND is_active = 1', [decoded.id]);
    if (!user) return res.status(401).json({ error: '用户不存在' });
    const token = generateStaffToken(user);
    res.json({ token });
  } catch {
    res.status(401).json({ error: '登录已过期' });
  }
}));

// 当前用户信息
router.get('/me', authMiddleware, wrap(async (req, res) => {
  const user = get('SELECT id, username, display_name, role FROM users WHERE id = ?', [req.user.id]);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  res.json(user);
}));

// 修改密码
router.put('/password', authMiddleware, wrap(async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  const user = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!bcrypt.compareSync(oldPassword, user.password_hash)) {
    return res.status(400).json({ error: '原密码错误' });
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  run('UPDATE users SET password_hash = ?, updated_at = datetime("now", "localtime") WHERE id = ?', [hash, req.user.id]);
  res.json({ message: '密码修改成功' });
}));

export default router;
