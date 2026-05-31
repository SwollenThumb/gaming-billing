import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard, Map, ListTodo, ShoppingCart, Users, Package,
  Settings, LogOut, Monitor, BarChart3, Gift, UserCog, ClipboardList
} from 'lucide-react';

const cashierNav = [
  { to: '/cashier', icon: LayoutDashboard, label: '今日概览', end: true },
  { to: '/cashier/floor', icon: Map, label: '座位图' },
  { to: '/cashier/sessions', icon: ListTodo, label: '进行中' },
  { to: '/cashier/retail', icon: ShoppingCart, label: '零售快卖' },
  { to: '/cashier/members', icon: Users, label: '会员查询' },
  { to: '/cashier/shift', icon: ClipboardList, label: '交班' },
];

const adminNav = [
  { to: '/admin', icon: BarChart3, label: '经营看板', end: true },
  { to: '/admin/devices', icon: Monitor, label: '设备管理' },
  { to: '/admin/zones', icon: Map, label: '分区管理' },
  { to: '/admin/packages', icon: Package, label: '套餐管理' },
  { to: '/admin/products', icon: ShoppingCart, label: '商品管理' },
  { to: '/admin/members', icon: Users, label: '会员管理' },
  { to: '/admin/coupons', icon: Gift, label: '优惠券' },
  { to: '/admin/staff', icon: UserCog, label: '员工管理' },
  { to: '/admin/orders', icon: ListTodo, label: '订单历史' },
  { to: '/admin/settings', icon: Settings, label: '系统设置' },
];

export default function CashierLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'owner' || user?.role === 'manager';

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div className="flex h-screen bg-gray-50">
      {/* 侧边栏 */}
      <aside className="w-56 bg-white border-r border-gray-200 flex flex-col">
        <div className="px-4 py-5 border-b">
          <h1 className="text-lg font-bold text-primary-700">游戏台球厅</h1>
          <p className="text-xs text-gray-500 mt-1">收银管理系统</p>
        </div>

        <nav className="flex-1 overflow-y-auto py-2">
          <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">收银台</div>
          {cashierNav.map(item => (
            <NavLink key={item.to} to={item.to} end={item.end}
              className={({ isActive }) => cn(
                'flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg text-sm transition-colors',
                isActive ? 'bg-primary-50 text-primary-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
              )}>
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}

          {isAdmin && (
            <>
              <div className="px-3 py-1 mt-4 text-xs font-medium text-gray-400 uppercase">管理后台</div>
              {adminNav.map(item => (
                <NavLink key={item.to} to={item.to} end={item.end}
                  className={({ isActive }) => cn(
                    'flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg text-sm transition-colors',
                    isActive ? 'bg-accent-50 text-accent-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
                  )}>
                  <item.icon size={18} />
                  {item.label}
                </NavLink>
              ))}
            </>
          )}
        </nav>

        <div className="border-t p-3">
          <div className="flex items-center gap-2 px-2 py-1">
            <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 text-sm font-medium">
              {user?.displayName?.[0] || 'A'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.displayName}</p>
              <p className="text-xs text-gray-500">{user?.role === 'owner' ? '管理员' : user?.role === 'manager' ? '经理' : '收银员'}</p>
            </div>
            <button onClick={handleLogout} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* 主内容区 */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
