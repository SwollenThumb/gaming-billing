import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { TIER_LABELS } from '@/types';
import type { Member } from '@/types';
import { Search, Snowflake } from 'lucide-react';

export default function MemberManagement() {
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState('');
  const { toast } = useToast();

  const load = () => { api.get('/members').then(res => setMembers(res.data)); };
  useEffect(() => { load(); }, []);

  const handleSearch = () => {
    api.get(`/members?search=${search}`).then(res => setMembers(res.data));
  };

  const handleFreeze = async (id: number) => {
    try { await api.put(`/members/${id}/freeze`); toast('操作成功', 'success'); load(); }
    catch { toast('操作失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">会员管理</h1>
      <div className="flex gap-2">
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="手机号或昵称" onKeyDown={e => e.key === 'Enter' && handleSearch()} />
        <Button onClick={handleSearch}><Search size={16} /></Button>
      </div>
      <Card><CardContent>
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left text-gray-500"><th className="py-2">昵称</th><th>手机</th><th>等级</th><th>余额</th><th>积分</th><th>累计消费</th><th>状态</th><th>注册时间</th><th>操作</th></tr></thead>
          <tbody>
            {members.map(m => (
              <tr key={m.id} className="border-b last:border-0">
                <td className="py-3 font-medium">{m.nickname}</td>
                <td>{m.phone}</td>
                <td><Badge variant={m.tier === 'gold' || m.tier === 'platinum' ? 'info' : 'default'}>{TIER_LABELS[m.tier]}</Badge></td>
                <td>{formatCurrency(m.balance)}</td><td>{m.points}</td><td>{formatCurrency(m.total_spent)}</td>
                <td><Badge variant={m.status === 'active' ? 'success' : 'danger'}>{m.status === 'active' ? '正常' : '冻结'}</Badge></td>
                <td className="text-xs">{m.created_at?.slice(0, 10)}</td>
                <td><Button size="sm" variant="ghost" onClick={() => handleFreeze(m.id)}><Snowflake size={14} /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent></Card>
    </div>
  );
}
