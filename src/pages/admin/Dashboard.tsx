import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';
import type { DashboardData } from '@/types';
import { DollarSign, Users, Monitor, TrendingUp } from 'lucide-react';

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    api.get('/reports/dashboard').then(res => setData(res.data)).catch(() => {});
  }, []);

  if (!data) return <div className="p-6">加载中...</div>;

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold">经营看板</h1>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><CardContent className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center"><DollarSign className="text-green-600" /></div>
          <div><p className="text-xl font-bold">{formatCurrency(data.todayRevenue)}</p><p className="text-xs text-gray-500">今日收入</p></div>
        </CardContent></Card>
        <Card><CardContent className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center"><Monitor className="text-blue-600" /></div>
          <div><p className="text-xl font-bold">{data.activeSessions}/{data.totalDevices}</p><p className="text-xs text-gray-500">设备使用中</p></div>
        </CardContent></Card>
        <Card><CardContent className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center"><Users className="text-purple-600" /></div>
          <div><p className="text-xl font-bold">{data.todayMembers}</p><p className="text-xs text-gray-500">今日新会员</p></div>
        </CardContent></Card>
        <Card><CardContent className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-100 flex items-center justify-center"><TrendingUp className="text-orange-600" /></div>
          <div><p className="text-xl font-bold">{data.todaySessions}</p><p className="text-xs text-gray-500">今日开台</p></div>
        </CardContent></Card>
      </div>

      <Card>
        <CardContent>
          <h3 className="font-semibold mb-4">近7天收入</h3>
          <div className="flex items-end gap-3 h-48">
            {data.revenueTrend.map((d, i) => {
              const max = Math.max(...data.revenueTrend.map(x => x.total), 1);
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-xs text-gray-500">{formatCurrency(d.total)}</span>
                  <div className="w-full bg-gradient-to-t from-primary-600 to-primary-400 rounded-t-lg" style={{ height: `${Math.max((d.total / max) * 100, 4)}%` }} />
                  <span className="text-xs text-gray-400">{d.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
