import { useState } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { TIER_LABELS, TIER_COLORS } from '@/types';
import type { Member } from '@/types';
import { Search, PlusCircle } from 'lucide-react';

export default function MemberLookup() {
  const [search, setSearch] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Member | null>(null);
  const [showRecharge, setShowRecharge] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState('');
  const { toast } = useToast();

  const handleSearch = async () => {
    if (!search) return;
    try {
      const res = await api.get(`/members?search=${search}`);
      setMembers(res.data);
      if (res.data.length === 0) toast('未找到会员', 'info');
    } catch { toast('查询失败', 'error'); }
  };

  const handleSelect = async (id: number) => {
    try {
      const res = await api.get(`/members/${id}`);
      setSelected(res.data);
    } catch { toast('获取详情失败', 'error'); }
  };

  const handleRecharge = async () => {
    if (!selected || !rechargeAmount) return;
    try {
      await api.post(`/members/${selected.id}/recharge`, { amount: Number(rechargeAmount), payment_method: 'cash' });
      toast('充值成功', 'success');
      setShowRecharge(false);
      setRechargeAmount('');
      handleSelect(selected.id);
    } catch (err: any) { toast(err?.error || '充值失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">会员查询</h1>

      <div className="flex gap-2">
        <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="输入手机号或昵称搜索"
          onKeyDown={e => e.key === 'Enter' && handleSearch()} />
        <Button onClick={handleSearch}><Search size={16} /></Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {members.map(m => (
          <Card key={m.id} className="cursor-pointer hover:shadow-md" onClick={() => handleSelect(m.id)}>
            <CardContent className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-lg">
                {m.nickname?.[0] || '?'}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{m.nickname}</span>
                  <Badge variant={m.tier === 'gold' || m.tier === 'platinum' ? 'info' : 'default'}>
                    {TIER_LABELS[m.tier]}
                  </Badge>
                </div>
                <p className="text-sm text-gray-500">{m.phone} | 余额: {formatCurrency(m.balance)} | 积分: {m.points}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!selected} onClose={() => setSelected(null)} title="会员详情" wide>
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-2xl">
                {selected.nickname?.[0] || '?'}
              </div>
              <div>
                <h3 className="text-xl font-bold">{selected.nickname}</h3>
                <p className="text-gray-500">{selected.phone}</p>
                <Badge variant="info">{TIER_LABELS[selected.tier]}</Badge>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <Card><CardContent className="text-center">
                <p className="text-2xl font-bold text-green-600">{formatCurrency(selected.balance)}</p>
                <p className="text-sm text-gray-500">余额</p>
              </CardContent></Card>
              <Card><CardContent className="text-center">
                <p className="text-2xl font-bold text-blue-600">{selected.points}</p>
                <p className="text-sm text-gray-500">积分</p>
              </CardContent></Card>
              <Card><CardContent className="text-center">
                <p className="text-2xl font-bold text-purple-600">{formatCurrency(selected.total_spent)}</p>
                <p className="text-sm text-gray-500">累计消费</p>
              </CardContent></Card>
            </div>

            {selected.coupons && selected.coupons.length > 0 && (
              <div>
                <h4 className="font-medium mb-2">可用优惠券</h4>
                <div className="flex flex-wrap gap-2">
                  {selected.coupons.map(c => (
                    <Badge key={c.id} variant="warning">{c.coupon_name}</Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={() => setShowRecharge(true)} className="gap-1"><PlusCircle size={16} /> 充值</Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={showRecharge} onClose={() => setShowRecharge(false)} title="会员充值">
        <div className="space-y-4">
          <Input type="number" value={rechargeAmount} onChange={e => setRechargeAmount(e.target.value)} placeholder="充值金额" />
          <div className="flex gap-2">
            {[100, 200, 500].map(a => (
              <Button key={a} variant="secondary" onClick={() => setRechargeAmount(String(a))}>
                {a}元 {a >= 500 ? '送15%' : a >= 200 ? '送10%' : '送5%'}
              </Button>
            ))}
          </div>
          <Button onClick={handleRecharge} className="w-full">确认充值</Button>
        </div>
      </Dialog>
    </div>
  );
}
