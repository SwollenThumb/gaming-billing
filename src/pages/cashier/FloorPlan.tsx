import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { cn, formatCurrency, getElapsedMinutes, DEVICE_ICONS, STATUS_LABELS } from '@/lib/utils';
import type { Device, BillingPackage, Member } from '@/types';

export default function FloorPlan() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [showActivate, setShowActivate] = useState(false);
  const [packages, setPackages] = useState<BillingPackage[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<number | null>(null);
  const [memberPhone, setMemberPhone] = useState('');
  const [foundMember, setFoundMember] = useState<Member | null>(null);
  const [payMethod, setPayMethod] = useState('cash');
  const [activationCode, setActivationCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const loadData = () => {
    api.get('/devices').then(res => setDevices(res.data));
    api.get('/zones').then(res => setZones(res.data));
  };

  useEffect(() => { loadData(); const timer = setInterval(loadData, 10000); return () => clearInterval(timer); }, []);

  const groupedDevices = zones.map(z => ({
    ...z,
    devices: devices.filter(d => d.zone_id === z.id),
  }));

  const handleDeviceClick = (device: Device) => {
    if (device.status === 'available') {
      setSelectedDevice(device);
      setActivationCode(null);
      setSelectedPkg(null);
      setMemberPhone('');
      setFoundMember(null);
      api.get(`/packages?device_id=${device.id}`).then(res => setPackages(res.data));
      setShowActivate(true);
    } else if (device.status === 'active' && device.active_session_id) {
      // 可以跳转到会话详情
    }
  };

  const lookupMember = async () => {
    if (!memberPhone) return;
    try {
      const res = await api.get(`/members?search=${memberPhone}`);
      if (res.data.length > 0) {
        setFoundMember(res.data[0]);
        toast(`找到会员: ${res.data[0].nickname} (${res.data[0].tier})`, 'success');
      } else {
        setFoundMember(null);
        toast('未找到该会员', 'info');
      }
    } catch { toast('查询失败', 'error'); }
  };

  const handleActivate = async () => {
    if (!selectedDevice || !selectedPkg) return toast('请选择套餐', 'error');
    setLoading(true);
    try {
      const pkg = packages.find(p => p.id === selectedPkg);
      const res = await api.post('/sessions', {
        device_id: selectedDevice.id,
        member_id: foundMember?.id,
        billing_mode: pkg?.type || 'time',
        package_id: selectedPkg,
        payment_method: payMethod,
      });
      if (res.data.code) {
        setActivationCode(res.data.code);
        toast('开台成功！', 'success');
      } else {
        toast('开台成功', 'success');
        setShowActivate(false);
      }
      loadData();
    } catch (err: any) {
      toast(err?.error || '开台失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">座位图</h1>
        <div className="flex items-center gap-4 text-sm">
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-400" /> 空闲</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-400" /> 使用中</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-yellow-400" /> 已暂停</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-gray-400" /> 维护</span>
        </div>
      </div>

      {groupedDevices.map(zone => (
        <div key={zone.id}>
          <h2 className="text-lg font-semibold mb-3 text-gray-700">{zone.name}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {zone.devices.map(device => (
              <Card key={device.id}
                className={cn('cursor-pointer transition-all hover:shadow-md border-2',
                  device.status === 'available' && 'border-green-300 hover:border-green-400',
                  device.status === 'active' && 'border-red-300',
                  device.status === 'paused' && 'border-yellow-300',
                  device.status === 'maintenance' && 'border-gray-300 opacity-60',
                )}
                onClick={() => handleDeviceClick(device)}>
                <CardContent className="text-center py-6">
                  <div className="text-3xl mb-2">{DEVICE_ICONS[device.device_type] || '📺'}</div>
                  <h3 className="font-semibold text-gray-900">{device.name}</h3>
                  <Badge variant={device.status === 'available' ? 'success' : device.status === 'active' ? 'danger' : device.status === 'paused' ? 'warning' : 'default'}>
                    {STATUS_LABELS[device.status]}
                  </Badge>
                  {device.status === 'active' && device.active_session_id && (
                    <p className="text-xs text-red-500 mt-1">
                      已用 {getElapsedMinutes(null)}分钟
                    </p>
                  )}
                  {device.status === 'available' && (
                    <p className="text-xs text-gray-500 mt-1">
                      {device.hourly_rate > 0 ? `${device.hourly_rate}元/时` : ''}
                      {device.session_rate > 0 ? ` ${device.session_rate}元/场` : ''}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          {zone.devices.length === 0 && <p className="text-gray-400 text-sm">暂无设备</p>}
        </div>
      ))}

      {/* 开台对话框 */}
      <Dialog open={showActivate} onClose={() => setShowActivate(false)} title={`开台 - ${selectedDevice?.name}`} wide>
        {activationCode ? (
          <div className="text-center py-8">
            <p className="text-lg text-gray-600 mb-4">请将验证码告知顾客</p>
            <div className="flex justify-center gap-3 mb-6">
              {activationCode.split('').map((digit, i) => (
                <div key={i} className="w-16 h-20 bg-primary-600 text-white text-4xl font-bold rounded-xl flex items-center justify-center shadow-lg">
                  {digit}
                </div>
              ))}
            </div>
            <p className="text-sm text-gray-500 mb-4">验证码10分钟内有效</p>
            <Button onClick={() => setShowActivate(false)}>关闭</Button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* 会员查询 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">会员手机号 (可选)</label>
              <div className="flex gap-2">
                <Input value={memberPhone} onChange={e => setMemberPhone(e.target.value)} placeholder="输入手机号查询会员" />
                <Button variant="secondary" onClick={lookupMember}>查询</Button>
              </div>
              {foundMember && (
                <div className="mt-2 p-2 bg-green-50 rounded-lg text-sm">
                  <span className="font-medium">{foundMember.nickname}</span>
                  <span className="ml-2 text-gray-500">{foundMember.phone}</span>
                  <Badge variant="info" className="ml-2">{foundMember.tier}</Badge>
                  <span className="ml-2 text-gray-500">余额: {formatCurrency(foundMember.balance)}</span>
                </div>
              )}
            </div>

            {/* 套餐选择 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">选择套餐</label>
              <div className="grid grid-cols-2 gap-2">
                {packages.map(pkg => (
                  <div key={pkg.id}
                    className={cn('p-3 rounded-lg border-2 cursor-pointer transition-colors',
                      selectedPkg === pkg.id ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-gray-300')}
                    onClick={() => setSelectedPkg(pkg.id)}>
                    <p className="font-medium">{pkg.name}</p>
                    <p className="text-sm text-gray-500">
                      {pkg.type === 'time' ? `${pkg.duration_minutes}分钟` : `${pkg.session_count}场`}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-lg font-bold text-primary-600">{formatCurrency(pkg.price)}</span>
                      {pkg.original_price && (
                        <span className="text-sm text-gray-400 line-through">{formatCurrency(pkg.original_price)}</span>
                      )}
                    </div>
                    {foundMember && pkg.member_price && (
                      <p className="text-xs text-green-600 mt-1">会员价: {formatCurrency(pkg.member_price)}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 支付方式 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">支付方式</label>
              <Select value={payMethod} onChange={e => setPayMethod(e.target.value)}>
                <option value="cash">现金</option>
                <option value="wechat">微信支付</option>
                <option value="alipay">支付宝</option>
                {foundMember && <option value="balance">余额支付</option>}
              </Select>
            </div>

            <Button onClick={handleActivate} disabled={loading || !selectedPkg} className="w-full" size="lg">
              {loading ? '处理中...' : '确认开台并生成激活码'}
            </Button>
          </div>
        )}
      </Dialog>
    </div>
  );
}
