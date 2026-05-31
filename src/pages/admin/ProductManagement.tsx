import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { formatCurrency } from '@/lib/utils';
import { Plus, Edit, Trash2 } from 'lucide-react';
import type { Product } from '@/types';

export default function ProductManagement() {
  const [products, setProducts] = useState<Product[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({ name: '', category: 'drink', price: '5', cost_price: '2', stock: '100' });
  const { toast } = useToast();

  const load = () => { api.get('/products').then(res => setProducts(res.data)); };
  useEffect(() => { load(); }, []);

  const handleSubmit = async () => {
    try {
      const data = { ...form, price: Number(form.price), cost_price: Number(form.cost_price), stock: Number(form.stock) };
      if (editing) await api.put(`/products/${editing.id}`, data);
      else await api.post('/products', data);
      toast(editing ? '更新成功' : '创建成功', 'success');
      setShowForm(false); setEditing(null); load();
    } catch (err: any) { toast(err?.error || '操作失败', 'error'); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确认删除？')) return;
    try { await api.delete(`/products/${id}`); toast('删除成功', 'success'); load(); }
    catch (err: any) { toast(err?.error || '删除失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">商品管理</h1>
        <Button onClick={() => { setEditing(null); setForm({ name: '', category: 'drink', price: '5', cost_price: '2', stock: '100' }); setShowForm(true); }} className="gap-1"><Plus size={16} /> 添加商品</Button>
      </div>
      <Card><CardContent>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-gray-500"><th className="py-2">名称</th><th>分类</th><th>售价</th><th>成本</th><th>库存</th><th>操作</th></tr></thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="py-3 font-medium">{p.name}</td>
                <td>{p.category === 'drink' ? '饮品' : p.category === 'snack' ? '零食' : p.category === 'food' ? '食品' : '其他'}</td>
                <td>{formatCurrency(p.price)}</td><td>{formatCurrency(p.cost_price)}</td>
                <td>{p.stock >= 0 ? p.stock : '不限'}</td>
                <td className="flex gap-1 py-2">
                  <Button size="sm" variant="ghost" onClick={() => { setEditing(p); setForm({ name: p.name, category: p.category, price: String(p.price), cost_price: String(p.cost_price), stock: String(p.stock) }); setShowForm(true); }}><Edit size={14} /></Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(p.id)}><Trash2 size={14} /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent></Card>
      <Dialog open={showForm} onClose={() => setShowForm(false)} title={editing ? '编辑商品' : '添加商品'}>
        <div className="space-y-3">
          <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="商品名称" />
          <Select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
            <option value="drink">饮品</option><option value="snack">零食</option><option value="food">食品</option><option value="other">其他</option>
          </Select>
          <div className="grid grid-cols-3 gap-2">
            <Input value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="售价" type="number" />
            <Input value={form.cost_price} onChange={e => setForm({ ...form, cost_price: e.target.value })} placeholder="成本" type="number" />
            <Input value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} placeholder="库存(-1不限)" type="number" />
          </div>
          <Button onClick={handleSubmit} className="w-full">{editing ? '保存' : '创建'}</Button>
        </div>
      </Dialog>
    </div>
  );
}
