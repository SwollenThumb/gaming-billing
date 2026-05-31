import { Card, CardContent } from '@/components/ui/card';

export default function Settings() {
  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold">系统设置</h1>
      <Card><CardContent>
        <h3 className="font-semibold mb-4">支付配置</h3>
        <div className="space-y-3 text-sm text-gray-600">
          <p>微信支付: <span className="text-yellow-600">未配置 (请联系管理员设置环境变量)</span></p>
          <p>支付宝: <span className="text-yellow-600">未配置 (请联系管理员设置环境变量)</span></p>
          <p className="text-xs text-gray-400">配置方式: 在 server/.env 文件中设置 WECHAT_APP_ID, WECHAT_MCH_ID, ALIPAY_APP_ID 等变量</p>
        </div>
      </CardContent></Card>
      <Card><CardContent>
        <h3 className="font-semibold mb-4">系统信息</h3>
        <div className="space-y-2 text-sm text-gray-600">
          <p>版本: 1.0.0</p>
          <p>数据库: SQLite (sql.js)</p>
          <p>运行环境: {import.meta.env.DEV ? '开发环境' : '生产环境'}</p>
        </div>
      </CardContent></Card>
    </div>
  );
}
