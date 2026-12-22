// Sidebar (tablet / desktop, >= 768px): logo + notification bell, hostel name, menu with
// icons, language switch, light / dark switch, user + logout at the bottom.
// On phones the TopBar + BottomNav are used.
// Menus:
//   owner                      -> Dashboard, Rooms, Residents, Payments, (Rules), Profile
//   superadmin                 -> Dashboard, Hostels, Owners, Profile
//   superadmin managing hostel -> Back to Admin + Dashboard, Rooms, Residents, Payments, (Rules)
// Rules is shown only when FEATURES.rules is true.
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Building2,
  CircleUser,
  DoorOpen,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useHostel } from '../context/HostelContext.jsx';
import { FEATURES } from '../config/features';
import Avatar from './ui/Avatar.jsx';
import LanguageToggle from './LanguageToggle.jsx';
import NotificationBell from './NotificationBell.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const hostelLinks = [
  { to: '/dashboard', label: 'sidebar.dashboard', icon: LayoutDashboard, end: true },
  { to: '/rooms', label: 'sidebar.rooms', icon: DoorOpen },
  { to: '/residents', label: 'sidebar.residents', icon: Users },
  { to: '/payments', label: 'sidebar.payments', icon: Wallet },
  { to: '/rules', label: 'sidebar.rules', icon: ScrollText, feature: 'rules' },
].filter((link) => !link.feature || FEATURES[link.feature]);

const profileLink = { to: '/profile', label: 'sidebar.profile', icon: CircleUser };

const adminLinks = [
  { to: '/admin/dashboard', label: 'sidebar.dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/hostels', label: 'sidebar.hostels', icon: Building2 },
  { to: '/admin/owners', label: 'sidebar.owners', icon: Users },
  profileLink,
];

export default function Sidebar() {
  const { t } = useTranslation();
  const { profile, hostel, logout } = useAuth();
  const managed = useHostel();
  const navigate = useNavigate();
  const isAdmin = profile?.role === 'superadmin';
  const managing = isAdmin && Boolean(managed.hostelId);

  let links;
  let subtitle;
  if (managing) {
    links = hostelLinks.map((link) => ({ ...link, to: managed.path(link.to) }));
    subtitle = managed.hostel?.name || t('sidebar.loadingHostel');
  } else if (isAdmin) {
    links = adminLinks;
    subtitle = t('common.roles.superadmin');
  } else {
    links = [...hostelLinks, profileLink];
    subtitle = hostel?.name;
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <aside className="sidebar" aria-label={t('sidebar.mainMenu')}>
      <div className="sidebar-head">
        <div className="brand">
          <span className="brand-mark">
            <Building2 size={20} />
          </span>
          {t('common.appName')}
        </div>
        <NotificationBell placement="sidebar" />
      </div>
      <div className="sidebar-subtitle">{subtitle}</div>

      <nav className="sidebar-nav">
        {managing && (
          <NavLink to="/admin/hostels" end className="nav-link nav-back">
            <ArrowLeft size={20} aria-hidden="true" />
            {t('sidebar.backToAdmin')}
          </NavLink>
        )}
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={Boolean(end)}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Icon size={20} aria-hidden="true" />
            {t(label)}
          </NavLink>
        ))}
      </nav>

      <LanguageToggle tone="light" className="sidebar-lang" />
      <ThemeToggle className="sidebar-theme" />

      <div className="sidebar-user">
        <Avatar name={profile?.full_name} size="sm" />
        <div className="sidebar-user-text">
          <div className="sidebar-user-name">{profile?.full_name}</div>
          <div className="sidebar-user-role">{t(isAdmin ? 'common.roles.superadmin' : 'common.roles.owner')}</div>
        </div>
        <button
          type="button"
          className="logout-button"
          onClick={handleLogout}
          aria-label={t('sidebar.logout')}
          title={t('sidebar.logout')}
        >
          <LogOut size={18} />
        </button>
      </div>
    </aside>
  );
}
