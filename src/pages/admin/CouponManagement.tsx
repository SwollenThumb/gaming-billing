import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { Plus } from 'lucide-react';
import type { Coupon } from '@/types';

export default function CouponManagement() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'discount', discount_value: '0.8', min_amount: '0', valid_days: '30', total_quantity: '-1', description: '' });
  const { toast } = useToast();

  const load = () => { api.get('/coupons').then(res => setCoupons(res.data)); };
  useEffect(() => { load(); }, []);

  const handleSubmit = async () => {
    try {
      await api.post('/coupons', { ...form, discount_value: Number(form.discount_value), min_amount: Number(form.min_amount), valid_days: Number(form.valid_days), total_quantity: Number(form.total_quantity) });
      toast('创建成功', 'success'); setShowForm(false); load();
    } catch (err: any) { toast(err?.error || '操作失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">优惠券管理</h1>
        <Button onClick={() => setShowForm(true)} className="gap-1"><Plus size={16} /> 创建优惠券</Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {coupons.map(c => (
          <Card key={c.id}><CardContent>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold">{c.name}</h3>
              <Badge variant={c.is_active ? 'success' : 'default'}>{c.is_active ? '启用' : '停用'}</Badge>
            </div>
            <p className="text-sm text-gray-500">
              {c.type === 'discount' ? `${c.discount_value * 10}折` : c.type === 'cash' ? `减${c.discount_value}元` : `免费${c.discount_value}分钟`}
              {c.min_amount > 0 ? ` (满${c.min_amount}元)` : ''}
            </p>
            <p className="text-xs text-gray-400 mt-1">已发{c.issued_count}/{c.total_quantity < 0 ? '无限' : c.total_quantity} | 有效{c.valid_days}天</p>
          </CardContent></Card>
        ))}
      </div>
      <Dialog open={showForm} onClose={() => setShowForm(false)} title="创建优惠券">
        <div className="space-y-3">
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="优惠券名称" />
          <Select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
            <option value="discount">折扣券</option><option value="cash">代金券</option><option value="time">时长券</option>
          </Select>
          <Input value={form.discount_value} onChange={e => setForm({ ...form, discount_value: e.target.value })}
            placeholder={form.type === 'discount' ? '折扣(0.8=8折)' : form.type === 'cash' ? '金额(元)' : '分钟数'} type="number" />
          <Input value={form.min_amount} onChange={e => setForm({ ...form, min_amount: e.target.value })} placeholder="最低消费(0=不限)" type="number" />
          <div className="grid grid-cols-2 gap-2">
            <Input value={form.valid_days} onChange={e => setForm({ ...form, valid_days: e.target.value })} placeholder="有效天数" type="number" />
            <Input value={form.total_quantity} onChange={e => setForm({ ...form, total_quantity: e.target.value })} placeholder="总量(-1=无限)" type="number" />
          </div>
          <Button onClick={handleSubmit} className="w-full">创建</Button>
        </div>
      </Dialog>
    </div>
  );
}
