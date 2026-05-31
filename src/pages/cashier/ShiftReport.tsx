import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { ShiftReport } from '@/types';
import { Clock, CheckCircle } from 'lucide-react';

export default function ShiftReportPage() {
  const [shifts, setShifts] = useState<ShiftReport[]>([]);
  const [currentShift, setCurrentShift] = useState<ShiftReport | null>(null);
  const { toast } = useToast();

  const load = () => {
    api.get('/shifts').then(res => {
      setShifts(res.data);
      const open = res.data.find((s: ShiftReport) => s.status === 'open');
      setCurrentShift(open || null);
    });
  };

  useEffect(() => { load(); }, []);

  const handleOpen = async () => {
    try { await api.post('/shifts/open'); toast('已开班', 'success'); load(); }
    catch (err: any) { toast(err?.error || '开班失败', 'error'); }
  };

  const handleClose = async () => {
    if (!confirm('确认交班？')) return;
    try {
      const res = await api.post('/shifts/close');
      toast(`交班完成！现金: ${formatCurrency(res.cashAmount)}`, 'success');
      load();
    } catch (err: any) { toast(err?.error || '交班失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">交班管理</h1>
        {!currentShift ? (
          <Button onClick={handleOpen} className="gap-1"><Clock size={16} /> 开班</Button>
        ) : (
          <Button variant="danger" onClick={handleClose}>交班结算</Button>
        )}
      </div>

      {currentShift && (
        <Card className="border-primary-300 bg-primary-50">
          <CardContent>
            <div className="flex items-center gap-2 mb-2">
              <Clock size={18} className="text-primary-600" />
              <span className="font-semibold text-primary-700">当前班次进行中</span>
            </div>
            <p className="text-sm text-gray-600">开班时间: {formatDate(currentShift.shift_start)}</p>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {shifts.map(s => (
          <Card key={s.id}>
            <CardContent>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{s.staff_name}</span>
                  <Badge variant={s.status === 'verified' ? 'success' : s.status === 'closed' ? 'default' : 'info'}>
                    {s.status === 'open' ? '进行中' : s.status === 'closed' ? '已交班' : '已审核'}
                  </Badge>
                </div>
                <span className="text-sm text-gray-500">{formatDate(s.shift_start)} ~ {formatDate(s.shift_end)}</span>
              </div>
              <div className="grid grid-cols-5 gap-4 text-sm">
                <div><span className="text-gray-500">现金</span><p className="font-medium">{formatCurrency(s.cash_amount)}</p></div>
                <div><span className="text-gray-500">微信</span><p className="font-medium">{formatCurrency(s.wechat_amount)}</p></div>
                <div><span className="text-gray-500">支付宝</span><p className="font-medium">{formatCurrency(s.alipay_amount)}</p></div>
                <div><span className="text-gray-500">开台数</span><p className="font-medium">{s.total_sessions}</p></div>
                <div><span className="text-gray-500">零售额</span><p className="font-medium">{formatCurrency(s.total_retail_sales)}</p></div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
