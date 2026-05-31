import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { useMemberAuth } from '@/lib/member-auth';
import { formatCurrency, formatDate } from '@/lib/utils';
import { TIER_LABELS } from '@/types';
import { User, Wallet, Star, Gift, CalendarCheck, LogOut, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function MemberCenter() {
  const { member, logout, refresh } = useMemberAuth();
  const [showLogin, setShowLogin] = useState(!member);
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsSent, setSmsSent] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [showRecharge, setShowRecharge] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState('');
  const [checkInResult, setCheckInResult] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const { toast } = useToast();
  const navigate = useNavigate();

  const sendSms = async () => {
    if (!/^1\d{10}$/.test(phone)) return toast('请输入正确手机号', 'error');
    try {
      const res = await api.post('/member-auth/send-code', { phone });
      setSmsCode(res.data.code || ''); // 开发阶段
      setSmsSent(true);
      setCountdown(60);
      const timer = setInterval(() => setCountdown(c => { if (c <= 1) { clearInterval(timer); return 0; } return c - 1; }), 1000);
      toast('验证码已发送', 'success');
    } catch (err: any) { toast(err?.error || '发送失败', 'error'); }
  };

  const handleLogin = async () => {
    try {
      const { login } = useMemberAuth();
      // This won't work directly, need to use the context
    } catch {}
  };

  const handleLoginSubmit = async () => {
    if (!phone || !smsCode) return toast('请输入手机号和验证码', 'error');
    try {
      const res = await api.post('/member-auth/login', { phone, code: smsCode });
      localStorage.setItem('member_token', res.data.token);
      toast('登录成功', 'success');
      setShowLogin(false);
      window.location.reload();
    } catch (err: any) { toast(err?.error || '登录失败', 'error'); }
  };

  const handleCheckIn = async () => {
    try {
      const res = await api.post('/member/check-in');
      setCheckInResult(res.data);
      toast(res.data.message, 'success');
      refresh();
    } catch (err: any) { toast(err?.error || '签到失败', 'error'); }
  };

  const handleRecharge = async () => {
    if (!rechargeAmount) return;
    try {
      const res = await api.post('/member/recharge', { amount: Number(rechargeAmount), payment_method: 'cash' });
      toast(`充值成功！${res.data.bonus > 0 ? `赠送${formatCurrency(res.data.bonus)}` : ''}`, 'success');
      setShowRecharge(false);
      refresh();
    } catch (err: any) { toast(err?.error || '充值失败', 'error'); }
  };

  useEffect(() => {
    if (member) {
      api.get('/member/orders').then(res => setOrders(res.data)).catch(() => {});
    }
  }, [member]);

  if (showLogin || !member) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-primary-600 to-primary-800 p-6">
        <div className="text-center pt-12 pb-8">
          <User size={48} className="text-white mx-auto mb-3" />
          <h1 className="text-2xl font-bold text-white">会员中心</h1>
          <p className="text-white/70 mt-1">登录享受更多优惠</p>
        </div>
        <div className="bg-white rounded-2xl p-6 space-y-4">
          <Input value={phone} onChange={e => setPhone(e.target.value)} placeholder="手机号" type="tel" maxLength={11} />
          <div className="flex gap-2">
            <Input value={smsCode} onChange={e => setSmsCode(e.target.value)} placeholder="验证码" className="flex-1" />
            <Button variant="secondary" onClick={sendSms} disabled={countdown > 0}>
              {countdown > 0 ? `${countdown}s` : '获取验证码'}
            </Button>
          </div>
          {smsCode && <p className="text-xs text-gray-400">开发阶段验证码: {smsCode}</p>}
          <Button onClick={handleLoginSubmit} className="w-full" size="lg">登录 / 注册</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* 头部 */}
      <div className="bg-gradient-to-r from-primary-600 to-accent-600 px-6 pt-8 pb-12 text-white">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-bold">会员中心</h1>
          <button onClick={() => { logout(); window.location.reload(); }} className="text-white/70"><LogOut size={20} /></button>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-2xl font-bold">
            {member.nickname?.[0] || '?'}
          </div>
          <div>
            <h2 className="text-lg font-bold">{member.nickname}</h2>
            <Badge variant="info">{TIER_LABELS[member.tier as keyof typeof TIER_LABELS]}</Badge>
          </div>
        </div>
      </div>

      {/* 数据卡片 */}
      <div className="mx-4 -mt-6 bg-white rounded-xl shadow-sm p-4 grid grid-cols-3 gap-4 text-center">
        <div>
          <p className="text-xl font-bold text-green-600">{formatCurrency(member.balance)}</p>
          <p className="text-xs text-gray-500">余额</p>
        </div>
        <div>
          <p className="text-xl font-bold text-blue-600">{member.points}</p>
          <p className="text-xs text-gray-500">积分</p>
        </div>
        <div>
          <p className="text-xl font-bold text-purple-600">{formatCurrency(member.total_spent)}</p>
          <p className="text-xs text-gray-500">累计消费</p>
        </div>
      </div>

      {/* 功能按钮 */}
      <div className="mx-4 mt-4 grid grid-cols-4 gap-3">
        <button onClick={handleCheckIn} className="flex flex-col items-center gap-1 p-3 bg-white rounded-xl shadow-sm">
          <CalendarCheck size={24} className="text-primary-500" />
          <span className="text-xs">签到</span>
        </button>
        <button onClick={() => setShowRecharge(true)} className="flex flex-col items-center gap-1 p-3 bg-white rounded-xl shadow-sm">
          <Wallet size={24} className="text-green-500" />
          <span className="text-xs">充值</span>
        </button>
        <button className="flex flex-col items-center gap-1 p-3 bg-white rounded-xl shadow-sm">
          <Gift size={24} className="text-purple-500" />
          <span className="text-xs">优惠券</span>
        </button>
        <button className="flex flex-col items-center gap-1 p-3 bg-white rounded-xl shadow-sm">
          <Star size={24} className="text-yellow-500" />
          <span className="text-xs">积分</span>
        </button>
      </div>

      {checkInResult && (
        <div className="mx-4 mt-4 p-3 bg-green-50 rounded-xl text-sm text-green-700">
          {checkInResult.message} (连续{checkInResult.consecutiveDays}天)
        </div>
      )}

      {/* 最近订单 */}
      <div className="mx-4 mt-4">
        <h3 className="font-semibold mb-3">最近消费</h3>
        {orders.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">暂无消费记录</p>
        ) : (
          <div className="space-y-2">
            {orders.slice(0, 5).map((o: any) => (
              <div key={o.id} className="bg-white rounded-lg p-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm">{o.device_name}</p>
                  <p className="text-xs text-gray-400">{formatDate(o.created_at)}</p>
                </div>
                <span className="font-bold text-red-600">{formatCurrency(o.final_amount || o.base_amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 充值对话框 */}
      <Dialog open={showRecharge} onClose={() => setShowRecharge(false)} title="余额充值">
        <div className="space-y-4">
          <Input type="number" value={rechargeAmount} onChange={e => setRechargeAmount(e.target.value)} placeholder="充值金额" />
          <div className="grid grid-cols-3 gap-2">
            {[100, 200, 500].map(a => (
              <Button key={a} variant="secondary" onClick={() => setRechargeAmount(String(a))} className="text-xs">
                {a}元<br /><span className="text-green-600">{a >= 500 ? '送15%' : a >= 200 ? '送10%' : '送5%'}</span>
              </Button>
            ))}
          </div>
          <Button onClick={handleRecharge} className="w-full">确认充值</Button>
        </div>
      </Dialog>
    </div>
  );
}
