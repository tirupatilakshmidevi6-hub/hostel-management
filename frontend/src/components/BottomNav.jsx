// Bottom navigation bar on phones (< 768px), like a mobile app. Hidden on larger screens.
//   owner                      -> Home, Rooms, Residents, Payments, Profile
//   superadmin                 -> Dashboard, Hostels, Owners, Profile
//   superadmin managing hostel -> the hostel's Home, Rooms, Residents, Payments + Profile
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, CircleUser, DoorOpen, House, LayoutDashboard, Users, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useHostel } from '../context/HostelContext.jsx';

const hostelTabs = [
  { to: '/dashboard', label: 'nav.home', icon: House, end: true },
  { to: '/rooms', label: 'sidebar.rooms', icon: DoorOpen },
  { to: '/residents', label: 'sidebar.residents', icon: Users },
  // Receipts belong to Payments
  { to: '/payments', label: 'sidebar.payments', icon: Wallet, also: '/receipts' },
];

const profileTab = { to: '/profile', label: 'sidebar.profile', icon: CircleUser };

const adminTabs = [
  { to: '/admin/dashboard', label: 'sidebar.dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/hostels', label: 'sidebar.hostels', icon: Building2, end: true },
  { to: '/admin/owners', label: 'sidebar.owners', icon: Users },
  profileTab,
];

export default function BottomNav() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const managed = useHostel();
  const location = useLocation();
  const isAdmin = profile?.role === 'superadmin';

  let tabs;
  if (isAdmin && managed.hostelId) {
    tabs = [...hostelTabs.map((tab) => ({ ...tab, to: managed.path(tab.to), also: tab.also && managed.path(tab.also) })), profileTab];
  } else if (isAdmin) {
    tabs = adminTabs;
  } else {
    tabs = [...hostelTabs, profileTab];
  }

  return (
    <nav className="bottom-nav" aria-label={t('sidebar.mainMenu')}>
      {tabs.map(({ to, label, icon: Icon, end, also }) => (
        <NavLink
          key={to}
          to={to}
          end={Boolean(end)}
          className={({ isActive }) =>
            `bottom-tab ${isActive || (also && location.pathname.startsWith(also)) ? 'active' : ''}`
          }
        >
          <Icon size={22} aria-hidden="true" />
          <span>{t(label)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
