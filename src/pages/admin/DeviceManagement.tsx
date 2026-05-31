import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { formatCurrency } from '@/lib/utils';
import type { Device } from '@/types';
import { Plus, Edit, QrCode, Wrench } from 'lucide-react';

export default function DeviceManagement() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Device | null>(null);
  const [form, setForm] = useState({ zone_id: '', name: '', device_type: 'ps5', billing_mode: 'both', hourly_rate: '30', session_rate: '38' });
  const [qrData, setQrData] = useState<{ dataUrl: string; name: string } | null>(null);
  const { toast } = useToast();

  const load = () => {
    api.get('/devices').then(res => setDevices(res.data));
    api.get('/zones').then(res => { setZones(res.data); if (res.data.length > 0 && !form.zone_id) setForm(f => ({ ...f, zone_id: res.data[0].id })); });
  };
  useEffect(() => { load(); }, []);

  const handleSubmit = async () => {
    try {
      if (editing) {
        await api.put(`/devices/${editing.id}`, { ...form, zone_id: Number(form.zone_id), hourly_rate: Number(form.hourly_rate), session_rate: Number(form.session_rate) });
      } else {
        await api.post('/devices', { ...form, zone_id: Number(form.zone_id), hourly_rate: Number(form.hourly_rate), session_rate: Number(form.session_rate) });
      }
      toast(editing ? '更新成功' : '创建成功', 'success');
      setShowForm(false); setEditing(null); load();
    } catch (err: any) { toast(err?.error || '操作失败', 'error'); }
  };

  const handleQR = async (id: number) => {
    try {
      const res = await api.get(`/devices/${id}/qrcode`);
      setQrData(res.data);
    } catch { toast('获取二维码失败', 'error'); }
  };

  const handleToggleMaintenance = async (id: number) => {
    try {
      const res = await api.post(`/devices/${id}/toggle-maintenance`);
      toast(res.message, 'success'); load();
    } catch { toast('操作失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">设备管理</h1>
        <Button onClick={() => { setEditing(null); setShowForm(true); }} className="gap-1"><Plus size={16} /> 添加设备</Button>
      </div>

      <Card>
        <CardContent>
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-gray-500">
              <th className="py-2">名称</th><th>分区</th><th>类型</th><th>计费</th><th>状态</th><th>操作</th>
            </tr></thead>
            <tbody>
              {devices.map(d => (
                <tr key={d.id} className="border-b last:border-0">
                  <td className="py-3 font-medium">{d.name}</td>
                  <td>{d.zone_name}</td>
                  <td>{d.device_type.toUpperCase()}</td>
                  <td className="text-xs">{d.hourly_rate}元/时 | {d.session_rate}元/场</td>
                  <td><Badge variant={d.status === 'available' ? 'success' : d.status === 'active' ? 'danger' : 'default'}>{d.status === 'available' ? '空闲' : d.status === 'active' ? '使用中' : d.status === 'maintenance' ? '维护' : d.status}</Badge></td>
                  <td className="flex gap-1 py-2">
                    <Button size="sm" variant="ghost" onClick={() => { setEditing(d); setForm({ zone_id: d.zone_id, name: d.name, device_type: d.device_type, billing_mode: d.billing_mode, hourly_rate: String(d.hourly_rate), session_rate: String(d.session_rate) }); setShowForm(true); }}><Edit size={14} /></Button>
                    <Button size="sm" variant="ghost" onClick={() => handleQR(d.id)}><QrCode size={14} /></Button>
                    <Button size="sm" variant="ghost" onClick={() => handleToggleMaintenance(d.id)}><Wrench size={14} /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={showForm} onClose={() => setShowForm(false)} title={editing ? '编辑设备' : '添加设备'}>
        <div className="space-y-3">
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="设备名称 (如: PS5-01)" />
          <Select value={form.zone_id} onChange={e => setForm({ ...form, zone_id: e.target.value })}>
            {zones.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
          </Select>
          <Select value={form.device_type} onChange={e => setForm({ ...form, device_type: e.target.value })}>
            <option value="ps5">PS5</option><option value="switch">Switch</option><option value="xbox">Xbox</option>
            <option value="billiard">台球</option><option value="pc">PC</option><option value="other">其他</option>
          </Select>
          <Select value={form.billing_mode} onChange={e => setForm({ ...form, billing_mode: e.target.value })}>
            <option value="both">按时+按场</option><option value="time">仅按时</option><option value="session">仅按场</option>
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Input value={form.hourly_rate} onChange={e => setForm({ ...form, hourly_rate: e.target.value })} placeholder="时价(元)" type="number" />
            <Input value={form.session_rate} onChange={e => setForm({ ...form, session_rate: e.target.value })} placeholder="场价(元)" type="number" />
          </div>
          <Button onClick={handleSubmit} className="w-full">{editing ? '保存' : '创建'}</Button>
        </div>
      </Dialog>

      <Dialog open={!!qrData} onClose={() => setQrData(null)} title="设备二维码">
        {qrData && (
          <div className="text-center">
            <p className="font-medium mb-3">{qrData.name}</p>
            <img src={qrData.dataUrl} alt="QR" className="mx-auto" />
            <p className="text-xs text-gray-500 mt-2">打印后贴在设备上</p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
