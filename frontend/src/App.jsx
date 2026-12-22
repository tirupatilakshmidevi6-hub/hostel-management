import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  FullPageLoading,
  OnlyWhenHome,
  PublicOnly,
  RequireAdmin,
  RequireAppUser,
  RequireOwner,
} from './components/RouteGuards.jsx';
import Layout from './components/Layout.jsx';
import { FEATURES } from './config/features';

// Every page is loaded only when it is opened (smaller first download).
// The chart library is used only by the Dashboard, so it loads with that page.
// The PDF libraries load only when a receipt PDF is made (utils/receiptPdf.js).

// Public (auth) pages
const Login = lazy(() => import('./pages/Login.jsx'));
const Signup = lazy(() => import('./pages/Signup.jsx'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail.jsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));

// Owner status pages
const Pending = lazy(() => import('./pages/Pending.jsx'));
const Blocked = lazy(() => import('./pages/Blocked.jsx'));
const CreateHostel = lazy(() => import('./pages/CreateHostel.jsx'));

// Hostel pages (owner's own hostel, or any hostel for the superadmin)
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Rooms = lazy(() => import('./pages/Rooms.jsx'));
const RoomDetail = lazy(() => import('./pages/RoomDetail.jsx'));
const Residents = lazy(() => import('./pages/Residents.jsx'));
const ResidentDetail = lazy(() => import('./pages/ResidentDetail.jsx'));
const Payments = lazy(() => import('./pages/Payments.jsx'));
const Receipt = lazy(() => import('./pages/Receipt.jsx'));
const Rules = lazy(() => import('./pages/Rules.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));

// Superadmin pages
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminHostels = lazy(() => import('./pages/admin/AdminHostels.jsx'));
const AdminOwners = lazy(() => import('./pages/admin/AdminOwners.jsx'));
const AdminOwnerDetail = lazy(() => import('./pages/admin/AdminOwnerDetail.jsx'));

// The same pages are used at /rooms (owner) and /admin/hostels/:hostelId/rooms (superadmin)
// The Rules page is hidden while FEATURES.rules is false (src/config/features.js).
const hostelPages = [
  ['dashboard', <Dashboard key="dashboard" />],
  ['rooms', <Rooms key="rooms" />],
  ['rooms/:id', <RoomDetail key="room" />],
  ['residents', <Residents key="residents" />],
  ['residents/:id', <ResidentDetail key="resident" />],
  ['payments', <Payments key="payments" />],
  ['receipts/:id', <Receipt key="receipt" />],
  ...(FEATURES.rules ? [['rules', <Rules key="rules" />]] : []),
];

export default function App() {
  return (
    // Pages outside the app layout (login, sign-up, ...) show a full-page skeleton while loading;
    // pages inside the layout show a skeleton in the content area (components/Layout.jsx).
    <Suspense fallback={<FullPageLoading />}>
      <Routes>
        {/* Logged-out pages (logged-in users are sent to their home page) */}
        <Route element={<PublicOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>

        {/* Opened from the reset email: the link logs the user in for this page */}
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Owner status pages */}
        <Route element={<OnlyWhenHome path="/pending" />}>
          <Route path="/pending" element={<Pending />} />
        </Route>
        <Route element={<OnlyWhenHome path="/blocked" />}>
          <Route path="/blocked" element={<Blocked />} />
        </Route>
        <Route element={<OnlyWhenHome path="/create-hostel" />}>
          <Route path="/create-hostel" element={<CreateHostel />} />
        </Route>

        {/* Approved owner with a hostel */}
        <Route element={<RequireOwner />}>
          <Route element={<Layout />}>
            {hostelPages.map(([path, element]) => (
              <Route key={path} path={`/${path}`} element={element} />
            ))}
          </Route>
        </Route>

        {/* Superadmin */}
        <Route element={<RequireAdmin />}>
          <Route element={<Layout />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/hostels" element={<AdminHostels />} />
            <Route path="/admin/owners" element={<AdminOwners />} />
            <Route path="/admin/owners/:id" element={<AdminOwnerDetail />} />
            {/* Managing one hostel: the same owner pages, scoped by X-Hostel-Id */}
            {hostelPages.map(([path, element]) => (
              <Route key={path} path={`/admin/hostels/:hostelId/${path}`} element={element} />
            ))}
          </Route>
        </Route>

        {/* Profile and notifications: owner or superadmin */}
        <Route element={<RequireAppUser />}>
          <Route element={<Layout />}>
            <Route path="/profile" element={<Profile />} />
            <Route path="/notifications" element={<Notifications />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}
