import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { CheckCircle, ArrowLeft } from 'lucide-react';

export default function CodeEntry() {
  const [code, setCode] = useState(['', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleChange = (index: number, value: string) => {
    if (!/^\d?$/.test(value)) return;
    const newCode = [...code];
    newCode[index] = value;
    setCode(newCode);
    if (value && index < 3) inputsRef.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  const handleSubmit = async () => {
    const fullCode = code.join('');
    if (fullCode.length !== 4) return toast('请输入4位验证码', 'error');

    setLoading(true);
    try {
      const res = await api.post('/activation/verify', { code: fullCode });
      if (res.data.success) {
        setSuccess(true);
        toast('设备已激活！', 'success');
      } else {
        toast(res.data.error || '验证码无效', 'error');
      }
    } catch (err: any) {
      toast(err?.error || '验证失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-green-50">
        <div className="text-center">
          <CheckCircle size={64} className="text-green-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-green-800 mb-2">激活成功!</h1>
          <p className="text-gray-600">设备已开启，请开始使用</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white px-6 py-4 shadow-sm flex items-center gap-3">
        <button onClick={() => navigate(-1)}><ArrowLeft size={20} /></button>
        <h1 className="text-lg font-bold">输入激活码</h1>
      </div>

      <div className="p-6 text-center">
        <p className="text-gray-600 mb-8">请输入前台提供的4位激活码</p>

        <div className="flex justify-center gap-4 mb-8">
          {code.map((digit, i) => (
            <input
              key={i}
              ref={el => { inputsRef.current[i] = el; }}
              type="tel"
              maxLength={1}
              value={digit}
              onChange={e => handleChange(i, e.target.value)}
              onKeyDown={e => handleKeyDown(i, e)}
              className="w-16 h-20 text-center text-3xl font-bold border-2 border-gray-300 rounded-xl focus:border-primary-500 focus:ring-2 focus:ring-primary-200 outline-none transition-all"
              autoFocus={i === 0}
            />
          ))}
        </div>

        {/* 数字键盘 */}
        <div className="grid grid-cols-3 gap-3 max-w-[280px] mx-auto">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, null, 0, 'del'].map((num, i) => (
            <button
              key={i}
              onClick={() => {
                if (num === 'del') {
                  const lastFilled = code.findLastIndex(c => c !== '');
                  if (lastFilled >= 0) handleChange(lastFilled, '');
                } else if (num !== null) {
                  const firstEmpty = code.findIndex(c => c === '');
                  if (firstEmpty >= 0) handleChange(firstEmpty, String(num));
                }
              }}
              className={`h-14 rounded-xl text-xl font-medium transition-colors ${num === null ? 'invisible' : num === 'del' ? 'text-gray-500 bg-gray-100' : 'bg-white border border-gray-200 hover:bg-gray-50 active:bg-gray-100'}`}
            >
              {num === 'del' ? '删除' : num}
            </button>
          ))}
        </div>

        <Button onClick={handleSubmit} disabled={loading || code.join('').length !== 4} className="w-full mt-6" size="lg">
          {loading ? '验证中...' : '确认激活'}
        </Button>
      </div>
    </div>
  );
}
