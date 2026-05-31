// 设备类型
export type DeviceType = 'ps5' | 'switch' | 'xbox' | 'billiard' | 'pc' | 'other';
export type DeviceStatus = 'available' | 'active' | 'maintenance' | 'offline';
export type BillingMode = 'time' | 'session' | 'both';
export type SessionStatus = 'pending' | 'active' | 'paused' | 'completed' | 'cancelled';
export type PaymentMethod = 'wechat' | 'alipay' | 'cash' | 'balance' | 'mixed';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded' | 'partial';
export type MemberTier = 'normal' | 'bronze' | 'silver' | 'gold' | 'platinum';
export type UserRole = 'owner' | 'manager' | 'cashier';
export type ZoneType = 'gaming' | 'billiard';
export type CouponType = 'discount' | 'cash' | 'time';

export interface Zone {
  id: number;
  name: string;
  type: ZoneType;
  description: string;
  sort_order: number;
  is_active: number;
}

export interface Device {
  id: number;
  zone_id: number;
  name: string;
  device_type: DeviceType;
  billing_mode: BillingMode;
  hourly_rate: number;
  session_rate: number;
  status: DeviceStatus;
  qr_token: string;
  notes: string;
  zone_name: string;
  active_session_id?: number;
}

export interface BillingPackage {
  id: number;
  name: string;
  type: 'time' | 'session';
  duration_minutes: number | null;
  session_count: number;
  price: number;
  original_price: number | null;
  applicable_zone_id: number | null;
  applicable_device_type: string | null;
  member_only: number;
  member_price: number | null;
  description: string;
  sort_order: number;
}

export interface Product {
  id: number;
  name: string;
  category: 'drink' | 'snack' | 'food' | 'other';
  price: number;
  cost_price: number;
  stock: number;
  image_url: string;
  sort_order: number;
}

export interface Session {
  id: number;
  device_id: number;
  member_id: number | null;
  billing_mode: string;
  package_id: number | null;
  status: SessionStatus;
  start_time: string | null;
  end_time: string | null;
  planned_duration: number | null;
  actual_duration: number | null;
  session_count: number;
  base_amount: number;
  extra_amount: number;
  retail_amount: number;
  total_amount: number;
  discount_amount: number;
  final_amount: number;
  payment_method: PaymentMethod | null;
  payment_status: PaymentStatus;
  activated_by_code: string | null;
  device_name: string;
  device_type: DeviceType;
  zone_name: string;
  member_name: string | null;
  member_phone: string | null;
  member_tier: MemberTier | null;
  package_name: string | null;
  items?: SessionItem[];
  created_at: string;
}

export interface SessionItem {
  id: number;
  session_id: number;
  product_id: number | null;
  item_name: string;
  quantity: number;
  unit_price: number;
  amount: number;
  category: 'retail' | 'overtime' | 'addon' | 'package';
}

export interface Member {
  id: number;
  phone: string;
  nickname: string;
  avatar_url: string;
  balance: number;
  points: number;
  tier: MemberTier;
  total_spent: number;
  status: string;
  created_at: string;
  coupons?: MemberCoupon[];
}

export interface MemberCoupon {
  id: number;
  coupon_id: number;
  status: 'unused' | 'used' | 'expired';
  expires_at: string;
  coupon_name: string;
  coupon_type: CouponType;
  discount_value: number;
}

export interface Payment {
  id: number;
  order_no: string;
  session_id: number | null;
  member_id: number | null;
  amount: number;
  method: PaymentMethod;
  status: string;
  trade_no: string | null;
  pay_time: string | null;
  description: string;
  created_at: string;
}

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  is_active: number;
}

export interface Coupon {
  id: number;
  name: string;
  type: CouponType;
  discount_value: number;
  min_amount: number;
  total_quantity: number;
  issued_count: number;
  valid_days: number;
  start_date: string | null;
  end_date: string | null;
  description: string;
  is_active: number;
}

export interface ShiftReport {
  id: number;
  staff_id: number;
  staff_name: string;
  shift_start: string;
  shift_end: string | null;
  cash_amount: number;
  wechat_amount: number;
  alipay_amount: number;
  total_sessions: number;
  total_retail_sales: number;
  status: 'open' | 'closed' | 'verified';
}

export interface DashboardData {
  todayRevenue: number;
  activeSessions: number;
  availableDevices: number;
  totalDevices: number;
  todayMembers: number;
  todaySessions: number;
  revenueTrend: { date: string; total: number }[];
  paymentDist: { method: string; count: number; total: number }[];
}

// 设备类型标签
export const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  ps5: 'PS5',
  switch: 'Switch',
  xbox: 'Xbox',
  billiard: '台球',
  pc: 'PC',
  other: '其他',
};

// 会员等级标签
export const TIER_LABELS: Record<MemberTier, string> = {
  normal: '普通会员',
  bronze: '铜牌会员',
  silver: '银牌会员',
  gold: '金牌会员',
  platinum: '铂金会员',
};

export const TIER_COLORS: Record<MemberTier, string> = {
  normal: 'text-gray-500',
  bronze: 'text-amber-600',
  silver: 'text-gray-400',
  gold: 'text-yellow-500',
  platinum: 'text-purple-500',
};

// 支付方式标签
export const PAY_METHOD_LABELS: Record<PaymentMethod, string> = {
  wechat: '微信支付',
  alipay: '支付宝',
  cash: '现金',
  balance: '余额',
  mixed: '混合支付',
};
