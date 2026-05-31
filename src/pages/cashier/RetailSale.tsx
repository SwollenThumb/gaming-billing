import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { formatCurrency } from '@/lib/utils';
import type { Product } from '@/types';
import { ShoppingCart, Minus, Plus } from 'lucide-react';

interface CartItem { product: Product; quantity: number; }

export default function RetailSale() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payMethod, setPayMethod] = useState('cash');
  const { toast } = useToast();

  useEffect(() => { api.get('/products').then(res => setProducts(res.data)); }, []);

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(i => i.product.id === product.id);
      if (existing) return prev.map(i => i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: number, delta: number) => {
    setCart(prev => prev.map(i => {
      if (i.product.id !== productId) return i;
      const newQty = i.quantity + delta;
      return newQty > 0 ? { ...i, quantity: newQty } : i;
    }).filter(i => i.quantity > 0));
  };

  const total = cart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return toast('购物车为空', 'error');
    try {
      await api.post('/retail', {
        items: cart.map(i => ({ product_id: i.product.id, quantity: i.quantity })),
        payment_method: payMethod,
      });
      toast('销售完成', 'success');
      setCart([]);
      api.get('/products').then(res => setProducts(res.data));
    } catch (err: any) { toast(err?.error || '销售失败', 'error'); }
  };

  const categories = [...new Set(products.map(p => p.category))];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">零售快卖</h1>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 商品列表 */}
        <div className="lg:col-span-2 space-y-4">
          {categories.map(cat => (
            <div key={cat}>
              <h3 className="font-medium text-gray-600 mb-2">
                {cat === 'drink' ? '饮品' : cat === 'snack' ? '零食' : cat === 'food' ? '食品' : '其他'}
              </h3>
              <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                {products.filter(p => p.category === cat).map(p => (
                  <Card key={p.id} className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => addToCart(p)}>
                    <CardContent className="text-center py-4">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-primary-600 font-bold mt-1">{formatCurrency(p.price)}</p>
                      {p.stock >= 0 && <p className="text-xs text-gray-400">库存: {p.stock}</p>}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* 购物车 */}
        <Card className="h-fit sticky top-6">
          <CardContent>
            <h3 className="font-semibold mb-3 flex items-center gap-2"><ShoppingCart size={18} /> 购物车</h3>
            {cart.length === 0 ? (
              <p className="text-gray-400 text-sm py-4 text-center">点击商品添加</p>
            ) : (
              <div className="space-y-2 mb-4">
                {cart.map(item => (
                  <div key={item.product.id} className="flex items-center gap-2">
                    <span className="flex-1 text-sm">{item.product.name}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateQty(item.product.id, -1)} className="w-6 h-6 rounded bg-gray-100 flex items-center justify-center">
                        <Minus size={12} />
                      </button>
                      <span className="w-6 text-center text-sm">{item.quantity}</span>
                      <button onClick={() => updateQty(item.product.id, 1)} className="w-6 h-6 rounded bg-gray-100 flex items-center justify-center">
                        <Plus size={12} />
                      </button>
                    </div>
                    <span className="text-sm font-medium w-16 text-right">{formatCurrency(item.product.price * item.quantity)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="border-t pt-3">
              <select value={payMethod} onChange={e => setPayMethod(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-sm mb-3">
                <option value="cash">现金</option>
                <option value="wechat">微信</option>
                <option value="alipay">支付宝</option>
              </select>
              <div className="flex items-center justify-between mb-3">
                <span className="font-medium">合计</span>
                <span className="text-xl font-bold text-red-600">{formatCurrency(total)}</span>
              </div>
              <Button onClick={handleCheckout} className="w-full" size="lg">确认收款</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
