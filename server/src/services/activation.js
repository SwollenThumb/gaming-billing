import { run, get, all } from '../db/index.js';

// 生成4位激活码
export function generateActivationCode(deviceId, sessionId, staffId) {
  const maxAttempts = 10;

  for (let i = 0; i < maxAttempts; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000)); // 1000-9999

    // 检查是否已被使用且未过期
    const existing = get(
      `SELECT id FROM activation_codes
       WHERE code = ? AND status = 'generated'
       AND expires_at > datetime('now', 'localtime')`,
      [code]
    );

    if (!existing) {
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);

      run(`INSERT INTO activation_codes (code, device_id, session_id, status, generated_by, expires_at)
           VALUES (?, ?, ?, 'generated', ?, datetime('now', 'localtime', '+10 minutes'))`,
        [code, deviceId, sessionId, staffId]);

      return { code, expiresAt };
    }
  }

  throw new Error('生成激活码失败，请稍后重试');
}

// 验证激活码
export function verifyActivationCode(code, qrToken) {
  // 查找激活码
  const activationCode = get(
    `SELECT ac.*, d.qr_token, d.id as did
     FROM activation_codes ac
     JOIN devices d ON ac.device_id = d.id
     WHERE ac.code = ? AND ac.status = 'generated'`,
    [code]
  );

  if (!activationCode) {
    return { success: false, error: '验证码无效或已使用' };
  }

  // 检查过期
  const now = new Date();
  const expires = new Date(activationCode.expires_at.replace(' ', 'T'));
  if (now > expires) {
    run("UPDATE activation_codes SET status = 'expired' WHERE id = ?", [activationCode.id]);
    return { success: false, error: '验证码已过期，请联系前台' };
  }

  // 检查设备匹配
  if (qrToken && activationCode.qr_token !== qrToken) {
    return { success: false, error: '验证码与当前设备不匹配' };
  }

  // 激活
  run(`UPDATE activation_codes SET status = 'used', used_at = datetime('now', 'localtime') WHERE id = ?`,
    [activationCode.id]);

  run(`UPDATE sessions SET status = 'active', start_time = datetime('now', 'localtime'), activated_by_code = ?,
       updated_at = datetime('now', 'localtime') WHERE id = ?`,
    [code, activationCode.session_id]);

  run("UPDATE devices SET status = 'active', updated_at = datetime('now', 'localtime') WHERE id = ?",
    [activationCode.device_id]);

  return {
    success: true,
    sessionId: activationCode.session_id,
    deviceId: activationCode.device_id,
  };
}

// 清理过期激活码
export function cleanupExpiredCodes() {
  run(`UPDATE activation_codes SET status = 'expired'
       WHERE status = 'generated' AND expires_at < datetime('now', 'localtime')`);
}
