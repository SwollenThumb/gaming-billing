import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, getElapsedMinutes, formatDuration, DEVICE_ICONS, STATUS_LABELS } from '@/lib/utils';
import type { Session, Product } from '@/types';
import { Pause, Play, Square, Plus } from 'lucide-react';

export default function ActiveSessions() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [showAddItem, setShowAddItem] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const { toast } = useToast();

  const load = () => {
    api.get('/sessions/active').then(res => setSessions(res.data));
  };

  useEffect(() => {
    load();
    api.get('/products').then(res => setProducts(res.data));
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  const handlePause = async (id: number) => {
    try { await api.put(`/sessions/${id}/pause`); toast('已暂停', 'success'); load(); }
    catch { toast('操作失败', 'error'); }
  };

  const handleResume = async (id: number) => {
    try { await api.put(`/sessions/${id}/resume`); toast('已恢复', 'success'); load(); }
    catch { toast('操作失败', 'error'); }
  };

  const handleEnd = async (session: Session) => {
    if (!confirm('确认结束此会话并结算？')) return;
    try {
      const res = await api.put(`/sessions/${session.id}/end`);
      toast(`结算完成，费用: ${formatCurrency(res.data.finalAmount)}`, 'success');
      load();
    } catch (err: any) { toast(err?.error || '结算失败', 'error'); }
  };

  const handleAddItem = async () => {
    if (!selectedSession || !selectedProduct) return;
    try {
      await api.put(`/sessions/${selectedSession.id}/add-item`, { product_id: selectedProduct, quantity });
      toast('添加成功', 'success');
      setShowAddItem(false);
      load();
    } catch (err: any) { toast(err?.error || '添加失败', 'error'); }
  };

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">进行中的会话</h1>

      {sessions.length === 0 && <p className="text-gray-500 py-8 text-center">当前没有进行中的会话</p>}

      <div className="space-y-3">
        {sessions.map(s => (
          <Card key={s.id}>
            <CardContent className="flex items-center gap-4">
              <div className="text-3xl">{DEVICE_ICONS[s.device_type] || '📺'}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{s.device_name}</span>
                  <Badge variant={s.status === 'active' ? 'danger' : 'warning'}>{STATUS_LABELS[s.status]}</Badge>
                  {s.zone_name && <span className="text-xs text-gray-400">{s.zone_name}</span>}
                </div>
                <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                  <span>开始: {s.start_time?.slice(11, 16)}</span>
                  <span>已用: {s.start_time ? formatDuration(getElapsedMinutes(s.start_time)) : '-'}</span>
                  {s.member_name && <span>会员: {s.member_name}</span>}
                  {s.package_name && <span>套餐: {s.package_name}</span>}
                </div>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-red-600">{formatCurrency(s.base_amount + (s.retail_amount || 0))}</p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="secondary" onClick={() => { setSelectedSession(s); setShowAddItem(true); }}>
                  <Plus size={14} />
                </Button>
                {s.status === 'active' ? (
                  <Button size="sm" variant="secondary" onClick={() => handlePause(s.id)}><Pause size={14} /></Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => handleResume(s.id)}><Play size={14} /></Button>
                )}
                <Button size="sm" variant="danger" onClick={() => handleEnd(s)}><Square size={14} /></Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={showAddItem} onClose={() => setShowAddItem(false)} title="添加商品">
        <div className="space-y-4">
          <Select value={selectedProduct || ''} onChange={e => setSelectedProduct(Number(e.target.value))}>
            <option value="">选择商品</option>
            {products.map(p => (
              <option key={p.id} value={p.id}>{p.name} - {formatCurrency(p.price)}</option>
            ))}
          </Select>
          <div>
            <label className="text-sm text-gray-600">数量</label>
            <Input type="number" min={1} value={quantity} onChange={e => setQuantity(Number(e.target.value))} />
          </div>
          <Button onClick={handleAddItem} className="w-full">确认添加</Button>
        </div>
      </Dialog>
    </div>
  );
}
