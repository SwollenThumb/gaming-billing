import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { Plus } from 'lucide-react';
import type { User } from '@/types';

export default function StaffManagement() {
  const [staff, setStaff] = useState<User[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ username: '', display_name: '', password: '123456', role: 'cashier' });
  const { toast } = useToast();

  const load = () => { api.get('/staff').then(res => setStaff(res.data)); };
  useEffect(() => { load(); }, []);

  const handleSubmit = async () => {
    try {
      await api.post('/staff', form);
      toast('创建成功', 'success'); setShowForm(false); load();
    } catch (err: any) { toast(err?.error || '操作失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">员工管理</h1>
        <Button onClick={() => setShowForm(true)} className="gap-1"><Plus size={16} /> 添加员工</Button>
      </div>
      <Card><CardContent>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-gray-500"><th className="py-2">用户名</th><th>姓名</th><th>角色</th><th>状态</th></tr></thead>
          <tbody>
            {staff.map(s => (
              <tr key={s.id} className="border-b last:border-0">
                <td className="py-3 font-medium">{s.username}</td>
                <td>{s.display_name}</td>
                <td><Badge variant={s.role === 'owner' ? 'info' : 'default'}>{s.role === 'owner' ? '管理员' : s.role === 'manager' ? '经理' : '收银员'}</Badge></td>
                <td><Badge variant={s.is_active ? 'success' : 'danger'}>{s.is_active ? '正常' : '禁用'}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent></Card>
      <Dialog open={showForm} onClose={() => setShowForm(false)} title="添加员工">
        <div className="space-y-3">
          <Input value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} placeholder="用户名" />
          <Input value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })} placeholder="姓名" />
          <Input value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="密码(默认123456)" />
          <Select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
            <option value="cashier">收银员</option><option value="manager">经理</option><option value="owner">管理员</option>
          </Select>
          <Button onClick={handleSubmit} className="w-full">创建</Button>
        </div>
      </Dialog>
    </div>
  );
}
