// Page shell.
//   Tablet / desktop (>= 768px): fixed dark sidebar on the left, content on the right.
//   Phone (< 768px): content + fixed bottom navigation bar (like a mobile app).
// A superadmin managing a hostel also sees the "Managing: ..." banner above the page.
// Pages are loaded on demand: while a page's code loads, a skeleton is shown in the content area.
import { Fragment, Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { useHostel } from '../context/HostelContext.jsx';
import BottomNav from './BottomNav.jsx';
import ManageBanner from './ManageBanner.jsx';
import Sidebar from './Sidebar.jsx';
import { SkeletonPage } from './ui/Skeleton.jsx';

export default function Layout() {
  const managed = useHostel();

  return (
    <div className="layout">
      <Sidebar />

      <main className="content">
        {managed.hostelId && <ManageBanner />}
        {/* New key per hostel so pages reload their data when the hostel changes */}
        <Fragment key={managed.hostelId || 'own'}>
          <Suspense fallback={<SkeletonPage />}>
            <Outlet />
          </Suspense>
        </Fragment>
      </main>

      <BottomNav />
    </div>
  );
}
