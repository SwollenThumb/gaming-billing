import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/utils';
import type { DashboardData } from '@/types';
import { DollarSign, Monitor, Users, Clock, Plus, ArrowRight } from 'lucide-react';

export default function CashierDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/reports/dashboard').then(res => setData(res.data)).catch(() => {});
  }, []);

  if (!data) return <div className="p-6 text-gray-500">加载中...</div>;

  const stats = [
    { label: '今日收入', value: formatCurrency(data.todayRevenue), icon: DollarSign, color: 'bg-green-500' },
    { label: '进行中', value: `${data.activeSessions}台`, icon: Monitor, color: 'bg-red-500' },
    { label: '空闲设备', value: `${data.availableDevices}/${data.totalDevices}`, icon: Monitor, color: 'bg-blue-500' },
    { label: '今日开台', value: data.todaySessions, icon: Clock, color: 'bg-purple-500' },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">今日概览</h1>
        <div className="flex gap-2">
          <Button onClick={() => navigate('/cashier/floor')} className="gap-2">
            <Plus size={16} /> 开台
          </Button>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <Card key={s.label}>
            <CardContent className="flex items-center gap-4">
              <div className={`${s.color} w-12 h-12 rounded-xl flex items-center justify-center`}>
                <s.icon size={24} className="text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold">{s.value}</p>
                <p className="text-sm text-gray-500">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 收入趋势 */}
      <Card>
        <CardContent>
          <h3 className="font-semibold mb-4">近7天收入趋势</h3>
          <div className="flex items-end gap-2 h-40">
            {data.revenueTrend.map((d, i) => {
              const max = Math.max(...data.revenueTrend.map(x => x.total), 1);
              const height = (d.total / max) * 100;
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-xs text-gray-500">{formatCurrency(d.total)}</span>
                  <div className="w-full bg-primary-500 rounded-t" style={{ height: `${Math.max(height, 4)}%` }} />
                  <span className="text-xs text-gray-400">{d.date.slice(5)}</span>
                </div>
              );
            })}
            {data.revenueTrend.length === 0 && <p className="text-gray-400 text-sm">暂无数据</p>}
          </div>
        </CardContent>
      </Card>

      {/* 支付方式分布 */}
      <Card>
        <CardContent>
          <h3 className="font-semibold mb-4">今日支付分布</h3>
          <div className="space-y-3">
            {data.paymentDist.map((p, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="text-sm w-20 text-gray-600">
                  {p.method === 'wechat' ? '微信' : p.method === 'alipay' ? '支付宝' : p.method === 'cash' ? '现金' : '余额'}
                </span>
                <div className="flex-1 bg-gray-100 rounded-full h-6 overflow-hidden">
                  <div className="h-full bg-primary-500 rounded-full flex items-center justify-end px-2"
                    style={{ width: `${Math.max((p.total / (data.todayRevenue || 1)) * 100, 10)}%` }}>
                    <span className="text-xs text-white">{formatCurrency(p.total)}</span>
                  </div>
                </div>
                <span className="text-sm text-gray-500">{p.count}笔</span>
              </div>
            ))}
            {data.paymentDist.length === 0 && <p className="text-gray-400 text-sm">暂无支付记录</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
