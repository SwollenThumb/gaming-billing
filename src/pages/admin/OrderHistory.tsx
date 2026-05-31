import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDate, STATUS_LABELS } from '@/lib/utils';
import { PAY_METHOD_LABELS } from '@/types';
import type { Session } from '@/types';
import { Search, Download } from 'lucide-react';

export default function OrderHistory() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState('');

  const load = () => {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (status) params.set('status', status);
    api.get(`/sessions/history/list?${params}`).then(res => setSessions(res.data.data || res.data));
  };
  useEffect(() => { load(); }, [date, status]);

  const exportCSV = () => {
    const header = 'ID,设备,区域,会员,套餐,状态,金额,支付方式,时间\n';
    const rows = sessions.map(s => `${s.id},${s.device_name},${s.zone_name || ''},${s.member_name || '散客'},${s.package_name || ''},${STATUS_LABELS[s.status] || s.status},${s.final_amount || s.base_amount},${s.payment_method || ''},${s.created_at}`).join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `订单_${date}.csv`; a.click();
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">订单历史</h1>
        <Button variant="secondary" onClick={exportCSV} className="gap-1"><Download size={16} /> 导出CSV</Button>
      </div>
      <div className="flex gap-3">
        <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-48" />
        <Select value={status} onChange={e => setStatus(e.target.value)} className="w-32">
          <option value="">全部状态</option>
          <option value="active">进行中</option><option value="completed">已完成</option>
          <option value="pending">待激活</option><option value="cancelled">已取消</option>
        </Select>
      </div>
      <Card><CardContent>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-gray-500">
            <th className="py-2">ID</th><th>设备</th><th>区域</th><th>会员</th><th>套餐</th><th>状态</th><th>金额</th><th>支付</th><th>时间</th>
          </tr></thead>
          <tbody>
            {sessions.map(s => (
              <tr key={s.id} className="border-b last:border-0">
                <td className="py-2">{s.id}</td>
                <td className="font-medium">{s.device_name}</td>
                <td>{s.zone_name}</td>
                <td>{s.member_name || <span className="text-gray-400">散客</span>}</td>
                <td>{s.package_name || '-'}</td>
                <td><Badge variant={s.status === 'completed' ? 'success' : s.status === 'active' ? 'danger' : 'default'}>{STATUS_LABELS[s.status] || s.status}</Badge></td>
                <td className="font-medium">{formatCurrency(s.final_amount || s.base_amount)}</td>
                <td>{s.payment_method ? (PAY_METHOD_LABELS[s.payment_method] || s.payment_method) : '-'}</td>
                <td className="text-xs text-gray-500">{formatDate(s.created_at)}</td>
              </tr>
            ))}
            {sessions.length === 0 && <tr><td colSpan={9} className="py-8 text-center text-gray-400">暂无订单</td></tr>}
          </tbody>
        </table>
      </CardContent></Card>
    </div>
  );
}
