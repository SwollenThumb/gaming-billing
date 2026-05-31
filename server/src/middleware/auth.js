import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'gaming-billing-secret-2024';
const STAFF_TOKEN_EXPIRY = '24h';
const MEMBER_TOKEN_EXPIRY = '7d';

export function generateStaffToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, type: 'staff' },
    JWT_SECRET,
    { expiresIn: STAFF_TOKEN_EXPIRY }
  );
}

export function generateMemberToken(member) {
  return jwt.sign(
    { id: member.id, phone: member.phone, type: 'member' },
    JWT_SECRET,
    { expiresIn: MEMBER_TOKEN_EXPIRY }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

// 员工认证中间件
export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未登录' });
  }
  try {
    const decoded = verifyToken(authHeader.slice(7));
    if (decoded.type !== 'staff') {
      return res.status(403).json({ error: '无权限' });
    }
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ error: '登录已过期' });
  }
}

// 会员认证中间件
export function memberAuthMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未登录' });
  }
  try {
    const decoded = verifyToken(authHeader.slice(7));
    if (decoded.type !== 'member') {
      return res.status(403).json({ error: '无权限' });
    }
    req.member = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ error: '登录已过期' });
  }
}

// 可选会员认证(不强制登录)
export function optionalMemberAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    try {
      const decoded = verifyToken(authHeader.slice(7));
      if (decoded.type === 'member') req.member = decoded;
    } catch {}
  }
  next();
}

// 角色检查
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: '权限不足' });
    }
    next();
  };
}

// 异步路由包装器
export function wrap(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
