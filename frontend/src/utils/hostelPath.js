// Paths for the hostel pages (dashboard, rooms, residents, payments, rules).
//   Owner:                       /rooms, /residents/5, ...
//   Superadmin managing hostel 3: /admin/hostels/3/rooms, /admin/hostels/3/residents/5, ...

const MANAGE_PATH = /^\/admin\/hostels\/(\d+)(\/|$)/;

// Hostel id from a URL like /admin/hostels/3/rooms, or null when not managing a hostel.
export function managedHostelIdFromPath(pathname) {
  const match = MANAGE_PATH.exec(pathname || '');
  return match ? Number(match[1]) : null;
}

// Builds a hostel page path. hostelId = null -> the owner's own path.
export function buildHostelPath(hostelId, path) {
  return hostelId ? `/admin/hostels/${hostelId}${path}` : path;
}
