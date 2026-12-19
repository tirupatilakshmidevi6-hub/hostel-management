// Route guards: send users to the right page based on login state, role and status.
import { Navigate, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CircleAlert, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { homePath } from '../utils/auth';
import AuthLayout from './AuthLayout.jsx';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import { Skeleton } from './ui/Skeleton.jsx';

// Full-page placeholder while we find out who is logged in (also used while a page's code loads)
export function FullPageLoading() {
  const { t } = useTranslation();
  return (
    <div className="full-page-loading" role="status" aria-label={t('common.loading')}>
      <div className="card stack gap-12">
        <Skeleton width={160} height={20} />
        <Skeleton width="100%" height={14} />
        <Skeleton width="70%" height={14} />
      </div>
    </div>
  );
}

// Logged in to Supabase but /api/me failed (e.g. backend not running)
function MeErrorScreen() {
  const { t } = useTranslation();
  const { meError, refreshMe, logout } = useAuth();
  return (
    <AuthLayout title={t('common.somethingWrong')} icon={CircleAlert}>
      <Alert>{meError}</Alert>
      <div className="stack gap-8">
        <Button icon={RefreshCw} block onClick={refreshMe}>
          {t('common.tryAgain')}
        </Button>
        <Button variant="secondary" icon={LogOut} block onClick={logout}>
          {t('sidebar.logout')}
        </Button>
      </div>
    </AuthLayout>
  );
}

// Runs the common checks; returns an element to render instead, or null if OK.
function useGate(allow) {
  const { authState, me } = useAuth();
  if (authState === 'loading') return <FullPageLoading />;
  if (authState === 'error') return <MeErrorScreen />;
  if (authState === 'out') return <Navigate to="/login" replace />;
  const home = homePath(me);
  if (!allow(home, me)) return <Navigate to={home} replace />;
  return null;
}

// /login, /signup, /forgot-password, /verify-email: logged-in users go to their home page
export function PublicOnly() {
  const { authState, me } = useAuth();
  if (authState === 'loading') return <FullPageLoading />;
  if (authState === 'error') return <MeErrorScreen />;
  if (authState === 'in') return <Navigate to={homePath(me)} replace />;
  return <Outlet />;
}

// /pending, /blocked, /create-hostel: only when that is the user's current home page
export function OnlyWhenHome({ path }) {
  const block = useGate((home) => home === path);
  return block || <Outlet />;
}

// Owner pages: approved owner with a hostel
export function RequireOwner() {
  const block = useGate((home) => home === '/dashboard');
  return block || <Outlet />;
}

// Superadmin pages
export function RequireAdmin() {
  const block = useGate((home, me) => me.profile.role === 'superadmin');
  return block || <Outlet />;
}

// /profile: approved owner with a hostel, or superadmin
export function RequireAppUser() {
  const block = useGate((home) => home === '/dashboard' || home === '/admin/dashboard');
  return block || <Outlet />;
}
