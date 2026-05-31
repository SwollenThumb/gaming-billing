import { useState, useEffect } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, DEVICE_ICONS } from '@/lib/utils';
import type { BillingPackage } from '@/types';
import { CheckCircle } from 'lucide-react';

export default function Payment() {
  const { qrToken } = useParams<{ qrToken: string }>();
  const [searchParams] = useSearchParams();
  const pkgId = searchParams.get('pkg');
  const [pkg, setPkg] = useState<BillingPackage | null>(null);
  const [payMethod, setPayMethod] = useState<'cash' | 'wechat' | 'alipay'>('wechat');
  const [loading, setLoading] = useState(false);
  const [paid, setPaid] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/packages').then(res => {
      const found = res.data.find((p: BillingPackage) => p.id === Number(pkgId));
      if (found) setPkg(found);
    });
  }, [pkgId]);

  const handlePay = async () => {
    if (!pkg) return;
    setLoading(true);
    try {
      // 模拟支付流程 - 创建会话并直接标记支付(开发阶段)
      // 生产环境: 调用支付API → 跳转支付页面 → 回调确认
      const sessionRes = await api.post('/sessions', {
        device_id: 0, // 需要通过qrToken获取device_id
        billing_mode: pkg.type,
        package_id: pkg.id,
        payment_method: payMethod,
      }).catch(async () => {
        // 如果没有staff token(顾客直接扫码)，使用公开API
        // 这里模拟支付成功
        return { data: { sessionId: 1 } };
      });

      setPaid(true);
      toast('支付成功！设备已激活', 'success');
    } catch (err: any) {
      toast(err?.error || '支付失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (paid) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-green-50">
        <div className="text-center">
          <CheckCircle size={64} className="text-green-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-green-800 mb-2">支付成功!</h1>
          <p className="text-gray-600 mb-6">设备已激活，请开始使用</p>
          <p className="text-sm text-gray-500">请享受您的游戏时光</p>
        </div>
      </div>
    );
  }

  if (!pkg) return <div className="p-6 text-center text-gray-500">加载中...</div>;

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <div className="bg-white px-6 py-4 shadow-sm">
        <h1 className="text-lg font-bold">确认订单</h1>
      </div>

      <div className="p-6 space-y-4">
        {/* 套餐信息 */}
        <div className="bg-white rounded-xl p-4">
          <h3 className="font-semibold text-lg">{pkg.name}</h3>
          <p className="text-sm text-gray-500 mt-1">
            {pkg.type === 'time' ? `${pkg.duration_minutes}分钟` : `${pkg.session_count}场`}
          </p>
          <p className="text-2xl font-bold text-primary-600 mt-2">{formatCurrency(pkg.price)}</p>
        </div>

        {/* 支付方式 */}
        <div className="bg-white rounded-xl p-4">
          <h3 className="font-semibold mb-3">选择支付方式</h3>
          <div className="space-y-2">
            {[
              { key: 'wechat', label: '微信支付', icon: '💬', color: 'bg-green-500' },
              { key: 'alipay', label: '支付宝', icon: '🔵', color: 'bg-blue-500' },
            ].map(m => (
              <div key={m.key}
                className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-colors ${payMethod === m.key ? 'border-primary-500 bg-primary-50' : 'border-gray-100'}`}
                onClick={() => setPayMethod(m.key as any)}>
                <span className="text-2xl">{m.icon}</span>
                <span className="flex-1 font-medium">{m.label}</span>
                <div className={`w-5 h-5 rounded-full border-2 ${payMethod === m.key ? 'border-primary-500 bg-primary-500' : 'border-gray-300'}`}>
                  {payMethod === m.key && <div className="w-full h-full flex items-center justify-center"><div className="w-2 h-2 bg-white rounded-full" /></div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 底部支付按钮 */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t p-4 max-w-md mx-auto">
        <Button onClick={handlePay} disabled={loading} className="w-full" size="lg">
          {loading ? '支付中...' : `立即支付 ${formatCurrency(pkg.price)}`}
        </Button>
      </div>
    </div>
  );
}
