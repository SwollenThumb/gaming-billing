import { get, run, all } from '../db/index.js';

// 会员等级折扣映射
const TIER_DISCOUNT = {
  normal: 1.0,
  bronze: 0.95,
  silver: 0.90,
  gold: 0.85,
  platinum: 0.80,
};

// 会员等级升级门槛
const TIER_THRESHOLDS = [
  { tier: 'platinum', minSpent: 10000 },
  { tier: 'gold', minSpent: 5000 },
  { tier: 'silver', minSpent: 2000 },
  { tier: 'bronze', minSpent: 500 },
  { tier: 'normal', minSpent: 0 },
];

// 计算会话费用
export function calculateSessionCost(session) {
  const device = get('SELECT * FROM devices WHERE id = ?', [session.device_id]);
  if (!device) throw new Error('设备不存在');

  let baseAmount = 0;

  if (session.package_id) {
    const pkg = get('SELECT * FROM billing_packages WHERE id = ?', [session.package_id]);
    if (pkg) {
      baseAmount = pkg.price;
      // 检查超时
      if (pkg.type === 'time' && pkg.duration_minutes && session.actual_duration > pkg.duration_minutes) {
        const overtimeMinutes = session.actual_duration - pkg.duration_minutes;
        const overtimeUnits = Math.ceil(overtimeMinutes / 15);
        const extraAmount = overtimeUnits * (device.hourly_rate / 4);
        return { baseAmount, extraAmount: Math.round(extraAmount * 100) / 100, retailAmount: session.retail_amount || 0 };
      }
    }
  } else if (session.billing_mode === 'time') {
    const hours = Math.ceil((session.actual_duration || 0) / 60);
    baseAmount = hours * device.hourly_rate;
  } else if (session.billing_mode === 'session') {
    baseAmount = (session.session_count || 1) * device.session_rate;
  }

  return {
    baseAmount: Math.round(baseAmount * 100) / 100,
    extraAmount: 0,
    retailAmount: session.retail_amount || 0,
  };
}

// 应用会员折扣
export function applyMemberDiscount(totalAmount, member) {
  if (!member) return { discountAmount: 0, finalAmount: totalAmount };
  const discount = TIER_DISCOUNT[member.tier] || 1.0;
  const finalAmount = Math.round(totalAmount * discount * 100) / 100;
  return {
    discountAmount: Math.round((totalAmount - finalAmount) * 100) / 100,
    finalAmount,
  };
}

// 应用优惠券
export function applyCoupon(totalAmount, memberCoupon) {
  if (!memberCoupon) return { discountAmount: 0, finalAmount: totalAmount };

  const coupon = get('SELECT * FROM coupons WHERE id = ?', [memberCoupon.coupon_id]);
  if (!coupon || memberCoupon.status !== 'unused') return { discountAmount: 0, finalAmount: totalAmount };

  // 检查最低消费
  if (coupon.min_amount > 0 && totalAmount < coupon.min_amount) {
    throw new Error(`优惠券需消费满${coupon.min_amount}元`);
  }

  let discountAmount = 0;
  if (coupon.type === 'discount') {
    discountAmount = Math.round(totalAmount * (1 - coupon.discount_value) * 100) / 100;
  } else if (coupon.type === 'cash') {
    discountAmount = Math.min(coupon.discount_value, totalAmount);
  } else if (coupon.type === 'time') {
    // 时间券 - 直接抵扣对应时长费用
    discountAmount = totalAmount; // 免费时长券全额抵扣
  }

  return {
    discountAmount: Math.round(discountAmount * 100) / 100,
    finalAmount: Math.round((totalAmount - discountAmount) * 100) / 100,
  };
}

// 应用积分抵扣 (100积分 = 1元)
export function applyPointsDiscount(finalAmount, pointsToUse, member) {
  if (!member || pointsToUse <= 0) return { discountAmount: 0, finalAmount, pointsUsed: 0 };
  const maxPoints = member.points;
  const actualPoints = Math.min(pointsToUse, maxPoints);
  const discountAmount = Math.min(Math.round(actualPoints / 100 * 100) / 100, finalAmount);
  return {
    discountAmount,
    finalAmount: Math.round((finalAmount - discountAmount) * 100) / 100,
    pointsUsed: actualPoints,
  };
}

// 结算会话 - 完整流程
export function finalizeBilling(sessionId, options = {}) {
  const { memberCouponId, pointsToUse } = options;
  const session = get('SELECT * FROM sessions WHERE id = ?', [sessionId]);
  if (!session) throw new Error('会话不存在');
  if (session.status === 'completed') throw new Error('会话已结束');

  const member = session.member_id ? get('SELECT * FROM members WHERE id = ?', [session.member_id]) : null;

  // 1. 计算基础费用
  const costs = calculateSessionCost(session);
  const totalAmount = Math.round((costs.baseAmount + costs.extraAmount + costs.retailAmount) * 100) / 100;

  // 2. 应用会员折扣
  let { discountAmount, finalAmount } = applyMemberDiscount(totalAmount, member);

  // 3. 应用优惠券
  let memberCoupon = null;
  if (memberCouponId) {
    memberCoupon = get('SELECT * FROM member_coupons WHERE id = ?', [memberCouponId]);
    const couponResult = applyCoupon(finalAmount, memberCoupon);
    discountAmount += couponResult.discountAmount;
    finalAmount = couponResult.finalAmount;
  }

  // 4. 应用积分
  let pointsUsed = 0;
  if (pointsToUse && member) {
    const pointsResult = applyPointsDiscount(finalAmount, pointsToUse, member);
    discountAmount += pointsResult.discountAmount;
    finalAmount = pointsResult.finalAmount;
    pointsUsed = pointsResult.pointsUsed;
  }

  // 5. 更新会话
  run(`UPDATE sessions SET
    base_amount = ?, extra_amount = ?, total_amount = ?,
    discount_amount = ?, final_amount = ?, points_used = ?,
    status = 'completed', end_time = datetime('now', 'localtime'),
    updated_at = datetime('now', 'localtime')
    WHERE id = ?`,
    [costs.baseAmount, costs.extraAmount, totalAmount, discountAmount, finalAmount, pointsUsed, sessionId]);

  // 6. 核销优惠券
  if (memberCoupon) {
    run('UPDATE member_coupons SET status = ?, used_at = datetime("now", "localtime"), used_in_session = ? WHERE id = ?',
      ['used', sessionId, memberCouponId]);
  }

  // 7. 扣除积分
  if (pointsUsed > 0 && member) {
    run('UPDATE members SET points = points - ? WHERE id = ?', [pointsUsed, member.id]);
    run(`INSERT INTO points_transactions (member_id, type, points, balance_after, source, reference_id)
      VALUES (?, 'spend', ?, ?, '消费抵扣', ?)`,
      [member.id, -pointsUsed, member.points - pointsUsed, sessionId]);
  }

  // 8. 消费积分 (1元=1积分)
  if (member && finalAmount > 0) {
    const earnPoints = Math.floor(finalAmount);
    if (earnPoints > 0) {
      const newPoints = (member.points - pointsUsed) + earnPoints;
      run('UPDATE members SET points = ?, total_spent = total_spent + ? WHERE id = ?',
        [newPoints, finalAmount, member.id]);
      run(`INSERT INTO points_transactions (member_id, type, points, balance_after, source, reference_id)
        VALUES (?, 'earn', ?, ?, '消费积分', ?)`,
        [member.id, earnPoints, newPoints, sessionId]);

      // 检查升级
      checkAndUpgradeTier(member.id);
    }
  }

  // 9. 释放设备
  run('UPDATE devices SET status = ? WHERE id = ?', ['available', session.device_id]);

  return { baseAmount: costs.baseAmount, extraAmount: costs.extraAmount, totalAmount, discountAmount, finalAmount, pointsUsed };
}

// 检查并升级会员等级
export function checkAndUpgradeTier(memberId) {
  const member = get('SELECT * FROM members WHERE id = ?', [memberId]);
  if (!member) return;

  for (const { tier, minSpent } of TIER_THRESHOLDS) {
    if (member.total_spent >= minSpent && member.tier !== tier) {
      run('UPDATE members SET tier = ?, tier_updated_at = datetime("now", "localtime") WHERE id = ?',
        [tier, memberId]);
      break;
    }
  }
}

// 签到积分奖励
const CHECKIN_REWARDS = [5, 10, 15, 20, 25, 30, 50]; // 连续1-7天

export function getCheckinReward(consecutiveDays) {
  const index = ((consecutiveDays - 1) % 7);
  return CHECKIN_REWARDS[index] || 5;
}
