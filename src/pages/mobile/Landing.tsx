import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, DEVICE_ICONS, STATUS_LABELS } from '@/lib/utils';
import type { Device, BillingPackage } from '@/types';
import { Wifi, Keyboard } from 'lucide-react';

export default function Landing() {
  const { qrToken } = useParams<{ qrToken: string }>();
  const [device, setDevice] = useState<Device | null>(null);
  const [packages, setPackages] = useState<BillingPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (!qrToken) return;
    api.get(`/devices/by-token/${qrToken}`).then(res => {
      setDevice(res.data);
      if (res.data.status === 'available') {
        return api.get(`/packages?device_id=${res.data.id}`);
      }
    }).then(res => {
      if (res) setPackages(res.data);
    }).catch(err => {
      setError(err?.error || '设备不存在');
    }).finally(() => setLoading(false));
  }, [qrToken]);

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center"><div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full mx-auto mb-3" /><p className="text-gray-500">加载中...</p></div>
    </div>
  );

  if (error) return (
    <div className="flex items-center justify-center min-h-screen p-6">
      <div className="text-center"><p className="text-4xl mb-4">😔</p><p className="text-lg text-gray-700">{error}</p></div>
    </div>
  );

  if (!device) return null;

  const isAvailable = device.status === 'available';
  const isActive = device.status === 'active';

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-600 to-primary-800 pb-20">
      {/* 设备信息头部 */}
      <div className="text-center pt-8 pb-6 px-6">
        <div className="text-5xl mb-3">{DEVICE_ICONS[device.device_type] || '📺'}</div>
        <h1 className="text-2xl font-bold text-white">{device.name}</h1>
        <p className="text-white/70 mt-1">{device.zone_name}</p>
        <Badge variant={isAvailable ? 'success' : 'warning'} className="mt-3">
          {isAvailable ? '当前可用' : isActive ? '使用中' : STATUS_LABELS[device.status]}
        </Badge>
      </div>

      {/* 内容区 */}
      <div className="bg-white rounded-t-3xl min-h-[60vh] px-6 pt-6">
        {isAvailable ? (
          <>
            <h2 className="text-lg font-bold mb-4">选择套餐开始游戏</h2>
            <div className="space-y-3">
              {packages.map(pkg => (
                <div key={pkg.id}
                  className="p-4 rounded-xl border-2 border-gray-100 hover:border-primary-300 transition-colors cursor-pointer"
                  onClick={() => navigate(`/mobile/scan/${qrToken}/pay?pkg=${pkg.id}`)}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold">{pkg.name}</h3>
                      <p className="text-sm text-gray-500 mt-1">
                        {pkg.type === 'time' ? `${pkg.duration_minutes}分钟` : `${pkg.session_count}场`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-primary-600">{formatCurrency(pkg.price)}</p>
                      {pkg.original_price && <p className="text-xs text-gray-400 line-through">{formatCurrency(pkg.original_price)}</p>}
                    </div>
                  </div>
                  {pkg.member_price && (
                    <p className="text-xs text-green-600 mt-2 bg-green-50 inline-block px-2 py-0.5 rounded">
                      会员专享: {formatCurrency(pkg.member_price)}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t">
              <Button variant="secondary" className="w-full gap-2" onClick={() => navigate('/mobile/code')}>
                <Keyboard size={18} /> 输入前台激活码
              </Button>
            </div>
          </>
        ) : isActive ? (
          <div className="text-center py-12">
            <p className="text-4xl mb-4">🎮</p>
            <p className="text-lg text-gray-700">设备正在使用中</p>
            <p className="text-sm text-gray-500 mt-2">请享受游戏，如需帮助请联系前台</p>
          </div>
        ) : (
          <div className="text-center py-12">
            <p className="text-4xl mb-4">🔧</p>
            <p className="text-lg text-gray-700">设备{STATUS_LABELS[device.status]}</p>
            <p className="text-sm text-gray-500 mt-2">请联系前台工作人员</p>
          </div>
        )}
      </div>
    </div>
  );
}
