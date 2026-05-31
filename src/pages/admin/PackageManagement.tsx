import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { formatCurrency } from '@/lib/utils';
import { Plus, Edit, Trash2 } from 'lucide-react';
import type { BillingPackage } from '@/types';

export default function PackageManagement() {
  const [packages, setPackages] = useState<BillingPackage[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BillingPackage | null>(null);
  const [form, setForm] = useState({ name: '', type: 'time', duration_minutes: '60', session_count: '1', price: '30', original_price: '', member_price: '', member_only: 0, description: '' });
  const { toast } = useToast();

  const load = () => { api.get('/packages').then(res => setPackages(res.data)); };
  useEffect(() => { load(); }, []);

  const handleSubmit = async () => {
    try {
      const data = { ...form, duration_minutes: form.type === 'time' ? Number(form.duration_minutes) : null, session_count: Number(form.session_count), price: Number(form.price), original_price: form.original_price ? Number(form.original_price) : null, member_price: form.member_price ? Number(form.member_price) : null };
      if (editing) await api.put(`/packages/${editing.id}`, data);
      else await api.post('/packages', data);
      toast(editing ? '更新成功' : '创建成功', 'success');
      setShowForm(false); setEditing(null); load();
    } catch (err: any) { toast(err?.error || '操作失败', 'error'); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除？')) return;
    try { await api.delete(`/packages/${id}`); toast('删除成功', 'success'); load(); }
    catch (err: any) { toast(err?.error || '删除失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">套餐管理</h1>
        <Button onClick={() => { setEditing(null); setForm({ name: '', type: 'time', duration_minutes: '60', session_count: '1', price: '30', original_price: '', member_price: '', member_only: 0, description: '' }); setShowForm(true); }} className="gap-1"><Plus size={16} /> 添加套餐</Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {packages.map(p => (
          <Card key={p.id}>
            <CardContent>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold">{p.name}</h3>
                <Badge variant={p.type === 'time' ? 'info' : 'success'}>{p.type === 'time' ? '按时' : '按场'}</Badge>
              </div>
              <p className="text-sm text-gray-500">{p.type === 'time' ? `${p.duration_minutes}分钟` : `${p.session_count}场`}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-lg font-bold text-primary-600">{formatCurrency(p.price)}</span>
                {p.original_price && <span className="text-sm text-gray-400 line-through">{formatCurrency(p.original_price)}</span>}
                {p.member_price && <span className="text-xs text-green-600">会员{formatCurrency(p.member_price)}</span>}
              </div>
              <div className="flex gap-1 mt-3">
                <Button size="sm" variant="ghost" onClick={() => { setEditing(p); setForm({ name: p.name, type: p.type, duration_minutes: String(p.duration_minutes || 60), session_count: String(p.session_count), price: String(p.price), original_price: p.original_price ? String(p.original_price) : '', member_price: p.member_price ? String(p.member_price) : '', member_only: p.member_only, description: p.description }); setShowForm(true); }}><Edit size={14} /></Button>
                <Button size="sm" variant="ghost" onClick={() => handleDelete(p.id)}><Trash2 size={14} /></Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Dialog open={showForm} onClose={() => setShowForm(false)} title={editing ? '编辑套餐' : '添加套餐'}>
        <div className="space-y-3">
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="套餐名称" />
          <Select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
            <option value="time">按时计费</option><option value="session">按场计费</option>
          </Select>
          {form.type === 'time' ? (
            <Input value={form.duration_minutes} onChange={e => setForm({ ...form, duration_minutes: e.target.value })} placeholder="时长(分钟)" type="number" />
          ) : (
            <Input value={form.session_count} onChange={e => setForm({ ...form, session_count: e.target.value })} placeholder="场次" type="number" />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Input value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="售价" type="number" />
            <Input value={form.original_price} onChange={e => setForm({ ...form, original_price: e.target.value })} placeholder="原价(划线)" type="number" />
          </div>
          <Input value={form.member_price} onChange={e => setForm({ ...form, member_price: e.target.value })} placeholder="会员价(可选)" type="number" />
          <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="描述" />
          <Button onClick={handleSubmit} className="w-full">{editing ? '保存' : '创建'}</Button>
        </div>
      </Dialog>
    </div>
  );
}
