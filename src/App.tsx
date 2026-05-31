import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/auth';
import { MemberAuthProvider } from '@/lib/member-auth';
import { ToastProvider } from '@/components/ui/toast';

import Login from '@/pages/Login';
import CashierLayout from '@/components/cashier/Layout';
import MobileLayout from '@/components/mobile/MobileLayout';

// 收银台页面
import CashierDashboard from '@/pages/cashier/Dashboard';
import FloorPlan from '@/pages/cashier/FloorPlan';
import ActiveSessions from '@/pages/cashier/ActiveSessions';
import RetailSale from '@/pages/cashier/RetailSale';
import MemberLookup from '@/pages/cashier/MemberLookup';
import ShiftReport from '@/pages/cashier/ShiftReport';

// 管理后台页面
import AdminDashboard from '@/pages/admin/Dashboard';
import DeviceManagement from '@/pages/admin/DeviceManagement';
import ZoneManagement from '@/pages/admin/ZoneManagement';
import PackageManagement from '@/pages/admin/PackageManagement';
import ProductManagement from '@/pages/admin/ProductManagement';
import MemberManagement from '@/pages/admin/MemberManagement';
import CouponManagement from '@/pages/admin/CouponManagement';
import StaffManagement from '@/pages/admin/StaffManagement';
import OrderHistory from '@/pages/admin/OrderHistory';
import Settings from '@/pages/admin/Settings';

// 手机端页面
import Landing from '@/pages/mobile/Landing';
import Payment from '@/pages/mobile/Payment';
import CodeEntry from '@/pages/mobile/CodeEntry';
import MemberCenter from '@/pages/mobile/MemberCenter';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen"><div className="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {/* 收银台 + 管理后台 (共用侧边栏) */}
      <Route element={<ProtectedRoute><CashierLayout /></ProtectedRoute>}>
        <Route path="/cashier" element={<CashierDashboard />} />
        <Route path="/cashier/floor" element={<FloorPlan />} />
        <Route path="/cashier/sessions" element={<ActiveSessions />} />
        <Route path="/cashier/retail" element={<RetailSale />} />
        <Route path="/cashier/members" element={<MemberLookup />} />
        <Route path="/cashier/shift" element={<ShiftReport />} />

        {/* 管理后台 */}
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/devices" element={<DeviceManagement />} />
        <Route path="/admin/zones" element={<ZoneManagement />} />
        <Route path="/admin/packages" element={<PackageManagement />} />
        <Route path="/admin/products" element={<ProductManagement />} />
        <Route path="/admin/members" element={<MemberManagement />} />
        <Route path="/admin/coupons" element={<CouponManagement />} />
        <Route path="/admin/staff" element={<StaffManagement />} />
        <Route path="/admin/orders" element={<OrderHistory />} />
        <Route path="/admin/settings" element={<Settings />} />
      </Route>

      {/* 手机扫码端 */}
      <Route element={<MobileLayout />}>
        <Route path="/mobile/scan/:qrToken" element={<Landing />} />
        <Route path="/mobile/scan/:qrToken/pay" element={<Payment />} />
        <Route path="/mobile/code" element={<CodeEntry />} />
        <Route path="/mobile/member" element={<MemberCenter />} />
      </Route>

      {/* 默认重定向 */}
      <Route path="/" element={<Navigate to="/cashier" replace />} />
      <Route path="*" element={<Navigate to="/cashier" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <MemberAuthProvider>
            <AppRoutes />
          </MemberAuthProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
