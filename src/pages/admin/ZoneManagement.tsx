import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { Plus, Edit, Trash2 } from 'lucide-react';
import type { Zone } from '@/types';

export default function ZoneManagement() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Zone | null>(null);
  const [form, setForm] = useState({ name: '', type: 'gaming', description: '' });
  const { toast } = useToast();

  const load = () => { api.get('/zones').then(res => setZones(res.data)); };
  useEffect(() => { load(); }, []);

  const handleSubmit = async () => {
    try {
      if (editing) await api.put(`/zones/${editing.id}`, form);
      else await api.post('/zones', form);
      toast(editing ? '更新成功' : '创建成功', 'success');
      setShowForm(false); setEditing(null); load();
    } catch (err: any) { toast(err?.error || '操作失败', 'error'); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除？')) return;
    try { await api.delete(`/zones/${id}`); toast('删除成功', 'success'); load(); }
    catch (err: any) { toast(err?.error || '删除失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">分区管理</h1>
        <Button onClick={() => { setEditing(null); setForm({ name: '', type: 'gaming', description: '' }); setShowForm(true); }} className="gap-1"><Plus size={16} /> 添加分区</Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {zones.map(z => (
          <Card key={z.id}>
            <CardContent className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">{z.name}</h3>
                <Badge variant={z.type === 'gaming' ? 'info' : 'success'}>{z.type === 'gaming' ? '游戏区' : '台球区'}</Badge>
                <p className="text-sm text-gray-500 mt-1">{z.description}</p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => { setEditing(z); setForm({ name: z.name, type: z.type, description: z.description }); setShowForm(true); }}><Edit size={14} /></Button>
                <Button size="sm" variant="ghost" onClick={() => handleDelete(z.id)}><Trash2 size={14} /></Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Dialog open={showForm} onClose={() => setShowForm(false)} title={editing ? '编辑分区' : '添加分区'}>
        <div className="space-y-3">
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="分区名称" />
          <Select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
            <option value="gaming">游戏区</option><option value="billiard">台球区</option>
          </Select>
          <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="描述" />
          <Button onClick={handleSubmit} className="w-full">{editing ? '保存' : '创建'}</Button>
        </div>
      </Dialog>
    </div>
  );
}
