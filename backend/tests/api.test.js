// End-to-end API tests: the real Express app, routes, middleware, schema.sql and seed.sql,
// running on PGlite (Postgres in memory). No Supabase project and no real data are used.
// Supabase Auth is replaced by a stand-in: token "tok-<uuid>" -> that user, and auth.admin.*
// works on a stub auth.users table.
// Run from the backend folder:  npm test
const fs = require('fs');
const path = require('path');
const { PGlite } = require('@electric-sql/pglite');

const BACKEND = path.join(__dirname, '..');
Object.assign(process.env, {
  DATABASE_URL: 'x', SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'x', PORT: '5099',
  CRON_SECRET: 'test-cron-secret',
  VAPID_PUBLIC_KEY: 'test-public-key', VAPID_PRIVATE_KEY: 'test-private-key', VAPID_SUBJECT: 'mailto:test@example.com',
});
const parsers = { 1082: (v) => v, 1700: (v) => parseFloat(v), 20: (v) => parseInt(v, 10) };

async function main() {
  const db = new PGlite();
  const raw = async (text, params = []) => {
    const r = await db.query(text, params, { parsers });
    return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
  };
  // PGlite is ONE connection. To behave like a real pool with row locks, a transaction
  // (connect ... release) holds the connection and every other query waits for it.
  let queue = Promise.resolve();
  const acquire = () => {
    let release;
    const done = new Promise((resolve) => (release = resolve));
    const ready = queue.then(() => release);
    queue = queue.then(() => done);
    return ready;
  };
  const adapter = {
    query: async (text, params) => {
      const release = await acquire();
      try {
        return await raw(text, params);
      } finally {
        release();
      }
    },
    connect: async () => {
      const release = await acquire();
      return { query: raw, release };
    },
  };
  const inject = (rel, exports) => {
    const p = require.resolve(path.join(BACKEND, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
  };
  inject('src/config/db.js', adapter);
  // Stand-in for the web-push package: records every push; endpoints with "gone" answer 410
  const pushes = [];
  const webPushPath = require.resolve('web-push', { paths: [BACKEND] });
  require.cache[webPushPath] = {
    id: webPushPath, filename: webPushPath, loaded: true,
    exports: {
      setVapidDetails: () => {},
      sendNotification: async (sub, payload) => {
        pushes.push({ endpoint: sub.endpoint, ...JSON.parse(payload) });
        if (sub.endpoint.includes('gone')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
        return { statusCode: 201 };
      },
    },
  };
  const passwords = {};
  const emailTaken = { status: 422, code: 'email_exists', message: 'A user with this email address has already been registered' };
  inject('src/config/supabase.js', {
    auth: {
      getUser: async (token) => {
        const m = /^tok-(.+)$/.exec(token);
        if (!m) return { data: { user: null }, error: { status: 401, message: 'bad jwt' } };
        return { data: { user: { id: m[1] } }, error: null };
      },
      // Stand-ins for Supabase's admin API, working on the stub auth.users table
      admin: {
        createUser: async ({ email, password, user_metadata }) => {
          const ex = await db.query('SELECT 1 FROM auth.users WHERE lower(email) = lower($1)', [email]);
          if (ex.rows.length) return { data: { user: null }, error: emailTaken };
          const id = require('crypto').randomUUID();
          await db.query('INSERT INTO auth.users VALUES ($1, $2, $3)', [id, email, JSON.stringify(user_metadata)]);
          passwords[id] = password;
          return { data: { user: { id, email } }, error: null };
        },
        updateUserById: async (id, attrs) => {
          if (attrs.email) {
            const ex = await db.query('SELECT 1 FROM auth.users WHERE lower(email) = lower($1) AND id <> $2', [attrs.email, id]);
            if (ex.rows.length) return { data: { user: null }, error: emailTaken };
            await db.query('UPDATE auth.users SET email = $1 WHERE id = $2', [attrs.email, id]);
          }
          if (attrs.password) passwords[id] = attrs.password;
          return { data: { user: { id } }, error: null };
        },
        deleteUser: async (id) => {
          await db.query('DELETE FROM auth.users WHERE id = $1', [id]);
          return { data: {}, error: null };
        },
      },
    },
  });

  // Stand-in for Supabase's auth schema
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, raw_user_meta_data JSONB);
                 CREATE ROLE anon; CREATE ROLE authenticated;`);
  // A user who signed up before schema.sql ran (backfill test)
  await db.exec(`INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-00000000000a', 'early@x.com', '{"full_name":"Early Bird"}')`);
  const schema = fs.readFileSync(path.join(BACKEND, 'database/schema.sql'), 'utf8');
  const seed = fs.readFileSync(path.join(BACKEND, 'database/seed.sql'), 'utf8');
  await db.exec(schema);
  await db.exec(seed);
  await db.exec(schema); // re-runnable clean setup
  await db.exec(seed);

  const signUp = (id, email, name, phone) =>
    db.query('INSERT INTO auth.users VALUES ($1, $2, $3)', [id, email, JSON.stringify({ full_name: name, phone })]);
  const ADMIN = '00000000-0000-0000-0000-000000000001';
  const OWNA = '00000000-0000-0000-0000-000000000002';
  const OWNB = '00000000-0000-0000-0000-000000000003';
  await signUp(ADMIN, 'admin@x.com', 'Admin', '9000000001');
  await signUp(OWNA, 'a@x.com', 'Owner A', '9000000002');
  await signUp(OWNB, 'b@x.com', 'Owner B', '9000000003');
  await db.exec(`UPDATE profiles SET role='superadmin', status='approved' WHERE email='admin@x.com'`);

  require(path.join(BACKEND, 'src/app.js'));
  await new Promise((r) => setTimeout(r, 300));

  let fails = 0;
  const check = (label, cond, extra) => {
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${!cond ? '  -> ' + JSON.stringify(extra) : ''}`);
    if (!cond) fails++;
  };
  const api = async (who, method, url, body, extraHeaders = {}) => {
    const headers = { 'Content-Type': 'application/json', ...extraHeaders };
    if (who) headers.Authorization = `Bearer tok-${who}`;
    const r = await fetch(`http://localhost:5099/api${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  };

  let r = await db.query("SELECT full_name, phone, role, status FROM profiles WHERE email='a@x.com'");
  check('trigger created pending owner profile', r.rows[0].full_name === 'Owner A' && r.rows[0].phone === '9000000002' && r.rows[0].role === 'owner' && r.rows[0].status === 'pending', r.rows[0]);
  r = await db.query("SELECT COUNT(*)::int n FROM profiles WHERE email='early@x.com'");
  check('backfill profile for earlier signup', r.rows[0].n === 1, r.rows[0]);

  r = await api(null, 'GET', '/rooms');
  check('no token -> 401', r.status === 401, r);
  r = await fetch('http://localhost:5099/api/me', { headers: { Authorization: 'Bearer garbage' } });
  check('bad token -> 401', r.status === 401, r.status);

  r = await api(OWNA, 'GET', '/me');
  check('pending owner can GET /me', r.status === 200 && r.body.profile.status === 'pending' && r.body.hostel === null, r.body);
  r = await api(OWNA, 'GET', '/rooms');
  check('pending owner -> 403 Waiting for admin approval', r.status === 403 && r.body.message === 'Waiting for admin approval' && r.body.code === 'PENDING_APPROVAL', r);
  r = await api(OWNA, 'GET', '/me');
  check('GET /me returns language (default en)', r.body.profile.language === 'en', r.body);
  r = await api(OWNA, 'PUT', '/me', { language: 'te' });
  check('pending owner cannot PUT /me (unchanged rule)', r.status === 403, r);
  r = await fetch('http://localhost:5099/api/me', { method: 'PUT', headers: { Authorization: `Bearer tok-${OWNA}`, 'Content-Type': 'application/json' }, body: '{bad' });
  check('bad JSON -> 400 INVALID_JSON', r.status === 400 && (await r.json()).code === 'INVALID_JSON', r.status);
  r = await api(OWNA, 'GET', '/nope');
  check('unknown route -> 404 NOT_FOUND', r.status === 404 && r.body.code === 'NOT_FOUND', r);
  r = await api(OWNA, 'POST', '/hostel', { name: 'A' });
  check('pending owner cannot create hostel', r.status === 403, r);
  r = await api(OWNA, 'GET', '/admin/stats');
  check('owner cannot use admin api', r.status === 403, r);

  r = await api(ADMIN, 'GET', '/admin/stats');
  check('admin stats', r.status === 200 && r.body.total_owners === 3 && r.body.pending === 3, r.body);
  r = await api(ADMIN, 'GET', '/admin/owners?status=pending&search=OWNER');
  check('admin owners filter+search', r.status === 200 && r.body.length === 2, r.body);
  r = await api(ADMIN, 'PATCH', `/admin/owners/${ADMIN}/status`, { status: 'blocked' });
  check('admin cannot block self', r.status === 400 && r.body.code === 'SELF_STATUS', r);
  // New owner signup -> each superadmin is told once (owner A loaded /me twice while pending)
  r = await api(ADMIN, 'GET', '/notifications');
  const signups = r.body.notifications.filter((n) => n.type === 'NEW_OWNER_SIGNUP');
  check('new owner signup notifies superadmin once', r.status === 200 && signups.length === 1 && signups[0].params.name === 'Owner A' && signups[0].link === '/admin/owners?status=pending', r.body);
  await api(OWNA, 'GET', '/me');
  r = await db.query("SELECT COUNT(*)::int n FROM notifications WHERE type = 'NEW_OWNER_SIGNUP'");
  check('loading /me again does not notify again', r.rows[0].n === 1, r.rows[0]);
  const adminSignupId = signups[0].id;
  r = await api(OWNA, 'GET', '/notifications');
  check('pending owner cannot read notifications', r.status === 403, r);

  r = await api(ADMIN, 'PATCH', `/admin/owners/${OWNA}/status`, { status: 'approved' });
  check('approve owner A', r.status === 200, r);
  r = await api(OWNA, 'GET', '/notifications');
  check('approved owner gets ACCOUNT_APPROVED, sees only own notifications', r.status === 200 && r.body.notifications.length === 1 && r.body.notifications[0].type === 'ACCOUNT_APPROVED' && r.body.notifications[0].is_read === false, r.body);
  r = await api(OWNA, 'PATCH', `/notifications/${adminSignupId}/read`);
  check("owner cannot mark another user's notification read", r.status === 404 && r.body.code === 'NOTIFICATION_NOT_FOUND', r);
  r = await api(OWNA, 'DELETE', `/notifications/${adminSignupId}`);
  check("owner cannot delete another user's notification", r.status === 404, r);
  r = await db.query('SELECT is_read FROM notifications WHERE id = $1', [adminSignupId]);
  check("other user's notification untouched", r.rows[0].is_read === false, r.rows[0]);

  r = await api(OWNA, 'PUT', '/me', { language: 'te' });
  check('PUT /me { language: te } saves only the language', r.status === 200 && r.body.profile.language === 'te' && r.body.profile.full_name === 'Owner A', r);
  r = await api(OWNA, 'GET', '/me');
  check('GET /me returns saved language', r.body.profile.language === 'te', r.body);
  r = await api(OWNA, 'PUT', '/me', { language: 'fr' });
  check('PUT /me bad language -> 400 INVALID_LANGUAGE', r.status === 400 && r.body.code === 'INVALID_LANGUAGE', r);
  r = await api(OWNA, 'PUT', '/me', { language: 'en' });
  check('PUT /me back to en', r.status === 200 && r.body.profile.language === 'en', r);
  r = await api(OWNA, 'GET', '/admin/stats');
  check('approved owner on admin api -> 403 FORBIDDEN', r.status === 403 && r.body.code === 'FORBIDDEN', r);
  r = await api(OWNA, 'PUT', '/me', { full_name: 'Owner A', phone: '9000000002', language: 'te' });
  check('PUT /me with name + language', r.status === 200 && r.body.profile.language === 'te', r);
  r = await api(OWNA, 'PUT', '/me', { full_name: 'Owner A', phone: '9000000002' });
  check('PUT /me without language keeps it', r.status === 200 && r.body.profile.language === 'te', r);
  await api(OWNA, 'PUT', '/me', { language: 'en' });
  await api(ADMIN, 'PATCH', `/admin/owners/${OWNB}/status`, { status: 'approved' });
  r = await api(ADMIN, 'GET', '/rooms');
  check('admin on hostel route without X-Hostel-Id -> 400 Select a hostel', r.status === 400 && r.body.message === 'Select a hostel' && r.body.code === 'SELECT_HOSTEL', r);

  r = await api(OWNA, 'GET', '/rooms');
  check('approved owner w/o hostel -> 403 create hostel', r.status === 403 && /create your hostel/.test(r.body.message) && r.body.code === 'HOSTEL_REQUIRED', r);
  r = await api(OWNA, 'POST', '/hostel', { name: 'Sunrise PG', city: 'Hyderabad', phone: '9000000099', address: 'Road 1' });
  check('create hostel A', r.status === 201 && r.body.hostel.name === 'Sunrise PG', r);
  r = await api(OWNA, 'POST', '/hostel', { name: 'Again' });
  check('second hostel -> 409', r.status === 409, r);
  r = await api(OWNB, 'POST', '/hostel', { name: 'Moonlight PG' });
  check('create hostel B', r.status === 201, r);

  r = await api(OWNA, 'GET', '/rules');
  check('default rules added for A', r.status === 200 && r.body.length === 5, r.body);
  const ruleA = r.body[0].id;

  // Owner A data
  r = await api(OWNA, 'POST', '/rooms', { room_no: '101', floor: 1, capacity: 1, rent_per_bed: 8000 });
  const roomA = r.body.id;
  r = await api(OWNB, 'POST', '/rooms', { room_no: '101', floor: 1, capacity: 2, rent_per_bed: 6000 });
  check('same room_no allowed in another hostel', r.status === 201, r);
  const roomB = r.body.id;
  r = await api(OWNA, 'POST', '/rooms', { room_no: '101', capacity: 1, rent_per_bed: 1 });
  check('duplicate room_no in same hostel -> 409 DUPLICATE_ROOM', r.status === 409 && r.body.code === 'DUPLICATE_ROOM' && r.body.params.room_no === '101', r);
  r = await api(OWNA, 'POST', '/rooms', { room_no: '', capacity: 0, rent_per_bed: 1 });
  check('room validation -> codes list', r.status === 400 && r.body.code === 'ROOM_NO_REQUIRED' && r.body.codes.includes('INVALID_CAPACITY'), r);
  r = await api(OWNA, 'POST', '/residents', { name: 'Asha', phone: '98765', room_id: roomA, join_date: '2026-11-01', monthly_rent: 8000 });
  check('resident bad phone -> INVALID_PHONE', r.status === 400 && r.body.code === 'INVALID_PHONE', r);
  r = await api(OWNA, 'POST', '/residents', { name: 'Asha', phone: '9876543210', room_id: roomA, join_date: '2026-11-01', monthly_rent: 8000 });
  check('A adds resident', r.status === 201, r);
  const resA = r.body.id;
  r = await api(OWNA, 'POST', '/residents', { name: 'Extra', phone: '9876543211', room_id: roomA, join_date: '2026-11-01', monthly_rent: 8000 });
  check('full room -> 400 ROOM_FULL', r.status === 400 && r.body.code === 'ROOM_FULL' && r.body.params.room_no === '101', r);
  r = await api(OWNA, 'DELETE', `/rooms/${roomA}`);
  check('delete room with residents -> ROOM_HAS_RESIDENTS', r.status === 400 && r.body.code === 'ROOM_HAS_RESIDENTS', r);
  r = await api(OWNA, 'GET', '/residents/abc');
  check('bad id -> INVALID_ID', r.status === 400 && r.body.code === 'INVALID_ID', r);

  // Cross-hostel attacks by owner B
  r = await api(OWNB, 'GET', '/rooms');
  check('B sees only own rooms', r.body.rooms.length === 1 && r.body.rooms[0].id === roomB, r.body);
  r = await api(OWNB, 'GET', `/residents/${resA}`);
  check('B cannot read A resident', r.status === 404 && r.body.code === 'RESIDENT_NOT_FOUND', r);
  r = await api(OWNB, 'PUT', `/rooms/${roomA}`, { room_no: 'X', capacity: 5, rent_per_bed: 1 });
  check('B cannot edit A room', r.status === 404, r);
  r = await api(OWNB, 'DELETE', `/rooms/${roomA}`);
  check('B cannot delete A room', r.status === 404, r);
  r = await api(OWNB, 'POST', '/residents', { name: 'Evil', phone: '9876543299', room_id: roomA, join_date: '2026-11-01', monthly_rent: 1 });
  check('B cannot put resident in A room', r.status === 400, r);
  r = await api(OWNB, 'PATCH', `/residents/${resA}/leave`, { leave_date: '2026-12-01' });
  check('B cannot mark A resident left', r.status === 404, r);
  r = await api(OWNB, 'DELETE', `/rules/${ruleA}`);
  check('B cannot delete A rule', r.status === 404, r);
  r = await api(OWNB, 'POST', '/rooms', { room_no: '999', capacity: 1, rent_per_bed: 1, hostel_id: 1 });
  r = await db.query("SELECT hostel_id FROM rooms WHERE room_no='999'");
  check('hostel_id in body ignored', r.rows[0].hostel_id !== 1, r.rows);

  // Payments scoped
  r = await api(OWNA, 'POST', '/payments/generate', { month: '2026-12' });
  check('A generate rent', r.body.created === 1, r.body);
  r = await api(OWNB, 'POST', '/payments/generate', { month: '2026-12' });
  check('B generate: 0 (no residents of A)', r.body.created === 0, r.body);
  r = await api(OWNA, 'GET', '/payments?month=2026-12');
  const payA = r.body.payments[0].id;
  r = await api(OWNB, 'POST', `/payments/${payA}/receipts`, { amount: 1, paid_date: '2026-12-02', mode: 'cash' });
  check('B cannot add receipt to A payment', r.status === 404 && r.body.code === 'PAYMENT_NOT_FOUND', r);
  r = await api(OWNA, 'PATCH', `/payments/${payA}`, { amount_paid: 3000, paid_date: '2026-12-02', mode: 'upi' });
  check('old "set total paid" PATCH is removed', r.status === 404, r);
  r = await api(OWNA, 'GET', '/receipts/next-number');
  check('next receipt number = SP-0001 (prefix from "Sunrise PG")', r.status === 200 && r.body.receipt_no === 'SP-0001', r);
  r = await api(OWNA, 'POST', `/payments/${payA}/receipts`, { amount: 0, paid_date: 'x', mode: 'card', reference: 'x'.repeat(51) });
  check('receipt validation codes', r.status === 400 && r.body.codes.includes('INVALID_AMOUNT') && r.body.codes.includes('INVALID_PAID_DATE') && r.body.codes.includes('INVALID_MODE') && r.body.codes.includes('REFERENCE_TOO_LONG'), r);
  r = await api(OWNA, 'POST', `/payments/${payA}/receipts`, { amount: 9000, paid_date: '2026-12-02', mode: 'cash' });
  check('amount more than balance -> AMOUNT_MORE_THAN_BALANCE', r.status === 400 && r.body.code === 'AMOUNT_MORE_THAN_BALANCE' && r.body.params.amount === 8000, r);
  r = await api(OWNA, 'POST', `/payments/${payA}/receipts`, { amount: 3000, paid_date: '2026-12-02', mode: 'upi', reference: 'UPI123', receipt_no: 'SP-0001' });
  check('A adds receipt 1 -> partial', r.status === 201 && r.body.receipt.receipt_no === 'SP-0001' && r.body.payment.status === 'partial' && r.body.payment.amount_paid === 3000 && r.body.receipt.reference === 'UPI123', r.body);
  const rcpt1 = r.body.receipt.id;
  r = await api(OWNA, 'POST', `/payments/${payA}/receipts`, { amount: 2000, paid_date: '2026-12-05', mode: 'cash', reference: 'ignored for cash' });
  check('A adds receipt 2 -> SP-0002, cash has no reference', r.status === 201 && r.body.receipt.receipt_no === 'SP-0002' && r.body.receipt.reference === null && r.body.payment.amount_paid === 5000 && r.body.payment.mode === 'cash' && r.body.payment.paid_date === '2026-12-05', r.body);
  const rcpt2 = r.body.receipt.id;
  r = await api(OWNA, 'POST', `/payments/${payA}/receipts`, { amount: 100, paid_date: '2026-12-05', mode: 'cash', receipt_no: 'sp-0001' });
  check('typed receipt number already used -> 409 RECEIPT_NO_EXISTS', r.status === 409 && r.body.code === 'RECEIPT_NO_EXISTS' && r.body.params.receipt_no === 'SP-0001', r);
  r = await api(OWNA, 'POST', `/payments/${payA}/receipts`, { amount: 500, paid_date: '2026-12-06', mode: 'bank', receipt_no: 'BOOK-17' });
  check('owner can type a receipt-book number', r.status === 201 && r.body.receipt.receipt_no === 'BOOK-17', r);
  const rcptBook = r.body.receipt.id;
  r = await api(OWNA, 'GET', '/receipts/next-number');
  check('typed number does not use up the auto sequence', r.body.receipt_no === 'SP-0003', r.body);
  r = await api(OWNA, 'POST', `/payments/${payA}/receipts`, { amount: 100, paid_date: '2026-12-06', mode: 'cash', receipt_no: 'SP-0003' });
  check('typed number equal to the next auto number', r.status === 201 && r.body.receipt.receipt_no === 'SP-0003', r);
  const rcpt3 = r.body.receipt.id;
  r = await api(OWNA, 'GET', `/payments/${payA}/receipts`);
  check('list receipts of a payment', r.status === 200 && r.body.map((x) => x.receipt_no).join(',') === 'SP-0001,SP-0002,BOOK-17,SP-0003', r.body);
  r = await api(OWNA, 'GET', `/receipts/${rcpt2}`);
  check('receipt view: hostel, resident, month, paid till now, balance', r.status === 200 && r.body.hostel.name === 'Sunrise PG' && r.body.resident.name === 'Asha' && r.body.resident.room_no === '101' && r.body.payment.month === '2026-12' && r.body.payment.amount_due === 8000 && r.body.payment.paid_till_now === 5000 && r.body.payment.balance === 3000 && r.body.receipt.amount === 2000, r.body);
  r = await api(OWNB, 'GET', `/receipts/${rcpt1}`);
  check('owner cannot see another hostel receipt', r.status === 404 && r.body.code === 'RECEIPT_NOT_FOUND', r);
  r = await api(OWNB, 'PATCH', `/receipts/${rcpt1}/cancel`, { reason: 'x' });
  check('owner cannot cancel another hostel receipt', r.status === 404, r);
  r = await api(OWNB, 'GET', `/payments/${payA}/receipts`);
  check('owner cannot list another hostel payment receipts', r.status === 404, r);
  r = await api(OWNA, 'PATCH', `/receipts/${rcpt3}/cancel`, {});
  check('cancel needs a reason', r.status === 400 && r.body.code === 'CANCEL_REASON_REQUIRED', r);
  r = await api(OWNA, 'PATCH', `/receipts/${rcpt3}/cancel`, { reason: 'Wrong amount' });
  check('cancel receipt updates totals', r.status === 200 && r.body.payment.amount_paid === 5500 && r.body.payment.status === 'partial' && r.body.payment.mode === 'bank', r.body);
  r = await api(OWNA, 'PATCH', `/receipts/${rcpt3}/cancel`, { reason: 'again' });
  check('cancel twice -> 409 RECEIPT_ALREADY_CANCELLED', r.status === 409 && r.body.code === 'RECEIPT_ALREADY_CANCELLED', r);
  r = await api(OWNA, 'GET', '/receipts/next-number');
  check('cancelled number is never reused', r.body.receipt_no === 'SP-0004', r.body);
  r = await api(OWNA, 'GET', `/receipts/${rcpt3}`);
  check('cancelled receipt still readable with reason', r.body.receipt.status === 'cancelled' && r.body.receipt.cancel_reason === 'Wrong amount', r.body);
  r = await db.query('SELECT COUNT(*)::int n FROM payment_receipts');
  check('receipts are never deleted', r.rows[0].n === 4, r.rows[0]);
  await api(OWNA, 'PATCH', `/receipts/${rcptBook}/cancel`, { reason: 'Duplicate' });
  await api(OWNA, 'PATCH', `/receipts/${rcpt2}/cancel`, { reason: 'Mistake' });
  r = await api(OWNA, 'GET', '/payments?month=2026-12');
  check('payments list: totals from valid receipts + receipts listed', r.body.payments[0].amount_paid === 3000 && r.body.payments[0].status === 'partial' && r.body.payments[0].paid_date === '2026-12-02' && r.body.payments[0].mode === 'upi' && r.body.payments[0].receipts.length === 4 && r.body.payments[0].receipts.filter((x) => x.status === 'cancelled').length === 3, r.body.payments[0]);
  r = await api(OWNA, 'GET', `/residents/${resA}`);
  check('resident profile shows receipt numbers per month', r.body.payments[0].receipts.map((x) => x.receipt_no).includes('SP-0001'), r.body.payments);
  r = await api(OWNA, 'GET', '/dashboard?month=2026-12');
  check('A dashboard: collection + occupancy', r.body.occupancy.total_beds === 1 && r.body.occupancy.filled_beds === 1 && r.body.occupancy.percent === 100 && r.body.collection.collected === 3000 && r.body.collection.balance === 5000 && r.body.collection.generated === true && r.body.collection.due_count === 1 && r.body.collection.percent === 38, r.body);
  check('A dashboard: rent due + recent payments with receipt no', r.body.rent_due.length === 1 && r.body.rent_due[0].balance === 5000 && r.body.rent_due[0].name === 'Asha' && r.body.recent_payments.length === 1 && r.body.recent_payments[0].receipt_no === 'SP-0001', r.body);
  check('A dashboard: last 6 months Jul..Dec', r.body.last_6_months.map((m) => m.month).join(',') === '2026-07,2026-08,2026-09,2026-10,2026-11,2026-12' && r.body.last_6_months[5].due === 8000 && r.body.last_6_months[5].collected === 3000, r.body.last_6_months);
  r = await api(OWNA, 'GET', '/dashboard?month=2026-11');
  check('A dashboard: month without rent -> not generated', r.body.collection.generated === false && r.body.rent_due.length === 0 && r.body.recent_payments.length === 0, r.body);
  // Room cards + room details
  const r102 = (await api(OWNA, 'POST', '/rooms', { room_no: '102', floor: 1, capacity: 3, rent_per_bed: 5000 })).body.id;
  await api(OWNA, 'POST', '/residents', { name: 'Bina', phone: '9876543220', room_id: r102, join_date: '2026-11-01', monthly_rent: 5000 });
  await api(OWNA, 'POST', '/residents', { name: 'Chitra', phone: '9876543221', room_id: r102, join_date: '2026-11-01', monthly_rent: 5000 });
  await api(OWNA, 'POST', '/payments/generate', { month: '2026-12' });
  let pays = (await api(OWNA, 'GET', '/payments?month=2026-12')).body.payments;
  const binaPay = pays.find((p) => p.resident_name === 'Bina');
  r = await api(OWNA, 'POST', `/payments/${binaPay.id}/receipts`, { amount: 5000, paid_date: '2026-12-03', mode: 'cash' });
  check('full amount in one receipt -> paid', r.body.payment.status === 'paid' && r.body.receipt.receipt_no === 'SP-0004', r.body);
  const r103 = (await api(OWNA, 'POST', '/rooms', { room_no: '103', floor: 2, capacity: 2, rent_per_bed: 4000 })).body.id;

  r = await api(OWNA, 'GET', '/rooms?month=2026-12');
  const byNo = Object.fromEntries(r.body.rooms.map((x) => [x.room_no, x]));
  check('rooms: 101 full, 1 pending (partial), has payments',
    byNo['101'].filled === 1 && byNo['101'].empty === 0 && byNo['101'].pending_count === 1 && byNo['101'].paid_count === 0 && byNo['101'].has_payments === true, byNo['101']);
  check('rooms: 102 2/3, 1 paid 1 pending',
    byNo['102'].filled === 2 && byNo['102'].empty === 1 && byNo['102'].paid_count === 1 && byNo['102'].pending_count === 1 && byNo['102'].rent_per_bed === 5000, byNo['102']);
  check('rooms: 103 empty, no payments', byNo['103'].filled === 0 && byNo['103'].empty === 2 && byNo['103'].has_payments === false, byNo['103']);
  r = await api(OWNA, 'GET', '/rooms?month=2026-11');
  check('rooms: Nov not generated', r.body.rooms.every((x) => x.has_payments === false && x.paid_count === 0), r.body);
  r = await api(OWNA, 'GET', '/rooms?month=bad');
  check('rooms: bad month 400 INVALID_MONTH', r.status === 400 && r.body.code === 'INVALID_MONTH', r);

  r = await api(OWNA, 'GET', `/rooms/${r102}?month=2026-12`);
  const bina = r.body.residents.find((x) => x.name === 'Bina');
  const chitra = r.body.residents.find((x) => x.name === 'Chitra');
  check('room detail: counts + residents', r.status === 200 && r.body.room.filled === 2 && r.body.room.empty === 1 && r.body.residents.length === 2, r.body);
  check('room detail: payment entries', bina.payment.status === 'paid' && bina.payment.amount_paid === 5000 && bina.payment.paid_date === '2026-12-03' && chitra.payment.status === 'pending' && chitra.join_date === '2026-11-01', r.body.residents);
  r = await api(OWNA, 'GET', `/rooms/${r102}?month=2026-11`);
  check('room detail: payment null when not generated', r.body.residents.every((x) => x.payment === null), r.body.residents);
  const noCompany = [
    await api(OWNA, 'GET', '/residents'),
    await api(OWNA, 'GET', `/residents/${resA}`),
    await api(OWNA, 'GET', `/rooms/${r102}?month=2026-12`),
  ].every((x) => !JSON.stringify(x.body).includes('company'));
  check('no "company" in resident/room responses', noCompany);
  r = await db.query("SELECT COUNT(*)::int n FROM information_schema.columns WHERE table_name='residents' AND column_name='company'");
  check('schema has no company column', r.rows[0].n === 0, r.rows[0]);
  r = await api(OWNB, 'GET', `/rooms/${r102}?month=2026-12`);
  check('room detail: other hostel -> 404', r.status === 404, r);
  await api(OWNA, 'DELETE', `/rooms/${r103}`);

  r = await api(OWNB, 'GET', '/dashboard?month=2026-12');
  check('B dashboard isolated', r.body.collection.total_due === 0 && r.body.occupancy.filled_beds === 0 && r.body.recent_payments.length === 0, r.body);
  r = await api(OWNA, 'GET', '/dashboard?month=2026-12');
  check('A dashboard: vacant rooms list', r.body.vacant_rooms.length === 1 && r.body.vacant_rooms[0].room_no === '102' && r.body.vacant_rooms[0].vacant === 1, r.body.vacant_rooms);

  // Receipt numbers per hostel: B has its own 0001, and receipts at the same time never share a number
  await api(OWNB, 'POST', '/residents', { name: 'Devi', phone: '9876543230', room_id: roomB, join_date: '2026-11-01', monthly_rent: 6000 });
  await api(OWNB, 'POST', '/payments/generate', { month: '2026-12' });
  const payB = (await api(OWNB, 'GET', '/payments?month=2026-12')).body.payments[0];
  r = await api(OWNB, 'GET', '/receipts/next-number');
  check('hostel B starts at its own MP-0001', r.body.receipt_no === 'MP-0001', r.body);
  const together = await Promise.all([1, 2, 3, 4, 5].map(() =>
    api(OWNB, 'POST', `/payments/${payB.id}/receipts`, { amount: 1000, paid_date: '2026-12-04', mode: 'cash' })));
  const nos = together.map((x) => x.body.receipt && x.body.receipt.receipt_no).sort();
  check('5 receipts at the same time: all saved, sequential, unique', together.every((x) => x.status === 201) && nos.join(',') === 'MP-0001,MP-0002,MP-0003,MP-0004,MP-0005', nos);
  r = await api(OWNB, 'GET', '/payments?month=2026-12');
  check('B payment total from 5 receipts', r.body.payments[0].amount_paid === 5000 && r.body.payments[0].status === 'partial', r.body.payments[0]);
  r = await db.query('SELECT name, receipt_counter FROM hostels ORDER BY id');
  check('receipt counters per hostel', r.rows[0].receipt_counter === 4 && r.rows[1].receipt_counter === 5, r.rows);
  r = await api(OWNB, 'PUT', '/hostel', { name: 'Moonlight PG', receipt_prefix: 'm-1' });
  check('bad receipt prefix -> INVALID_RECEIPT_PREFIX', r.status === 400 && r.body.code === 'INVALID_RECEIPT_PREFIX', r);
  r = await api(OWNB, 'PUT', '/hostel', { name: 'Moonlight PG', receipt_prefix: 'moon' });
  check('owner changes receipt prefix', r.status === 200 && r.body.hostel.receipt_prefix === 'MOON', r);
  r = await api(OWNB, 'GET', '/receipts/next-number');
  check('new prefix continues the counter', r.body.receipt_no === 'MOON-0006', r.body);
  r = await api(OWNB, 'PUT', '/hostel', { name: 'Moonlight PG' });
  check('hostel update without prefix keeps it', r.body.hostel.receipt_prefix === 'MOON', r.body);
  await api(OWNB, 'PUT', '/hostel', { name: 'Moonlight PG', receipt_prefix: 'MP' });
  // Put hostel B back as it was (later tests count its rows)
  await db.query('DELETE FROM payment_receipts WHERE hostel_id = $1', [payB.hostel_id]);
  await db.query('DELETE FROM payments WHERE hostel_id = $1', [payB.hostel_id]);
  await db.query("DELETE FROM residents WHERE name = 'Devi'");

  // Profile + hostel update
  r = await api(OWNA, 'PUT', '/me', { full_name: 'Owner A2', phone: '9000000022' });
  check('update profile', r.status === 200 && r.body.profile.full_name === 'Owner A2', r);
  r = await api(OWNA, 'PUT', '/me', { full_name: 'X', phone: '123' });
  check('profile phone validation', r.status === 400, r);
  r = await api(OWNA, 'PUT', '/hostel', { name: 'Sunrise PG Main', city: 'Hyd' });
  check('update hostel', r.status === 200 && r.body.hostel.name === 'Sunrise PG Main', r);

  // Admin detail
  r = await api(ADMIN, 'GET', `/admin/owners/${OWNA}`);
  check('admin owner detail', r.status === 200 && r.body.hostel.name === 'Sunrise PG Main' && r.body.counts.rooms === 2 && r.body.counts.active_residents === 3, r.body);
  r = await api(ADMIN, 'GET', `/admin/owners/${ADMIN}`);
  check('admin detail of a superadmin account', r.status === 200 && r.body.owner.role === 'superadmin' && r.body.hostel === null, r);
  r = await api(ADMIN, 'GET', '/admin/owners/not-a-uuid');
  check('admin detail bad id -> 400', r.status === 400, r);
  r = await api(ADMIN, 'GET', '/admin/owners');
  check('admin list shows hostel name', r.body.find((o) => o.id === OWNA).hostel_name === 'Sunrise PG Main', r.body);

  // Block
  await api(ADMIN, 'PATCH', `/admin/owners/${OWNB}/status`, { status: 'blocked' });
  r = await api(OWNB, 'GET', '/rooms');
  check('blocked owner -> 403 Your account is blocked', r.status === 403 && r.body.message === 'Your account is blocked' && r.body.code === 'ACCOUNT_BLOCKED', r);
  r = await api(OWNB, 'GET', '/me');
  check('blocked owner can still GET /me', r.status === 200 && r.body.profile.status === 'blocked', r);
  r = await api(ADMIN, 'GET', '/admin/stats');
  check('stats after changes', r.body.approved === 1 && r.body.blocked === 1 && r.body.pending === 1 && r.body.total_hostels === 2 && r.body.total_residents === 3, r.body);

  // ================= Superadmin full access =================
  const hostelA = (await db.query('SELECT id FROM hostels WHERE owner_id = $1', [OWNA])).rows[0].id;
  const hostelB = (await db.query('SELECT id FROM hostels WHERE owner_id = $1', [OWNB])).rows[0].id;
  const asHostel = (id) => ({ 'X-Hostel-Id': String(id) });
  const countIn = async (table, hostelId) =>
    (await db.query(`SELECT COUNT(*)::int n FROM ${table} WHERE hostel_id = $1`, [hostelId])).rows[0].n;

  // Owner cannot use X-Hostel-Id to reach another hostel
  const roomsOfA = (await api(OWNA, 'GET', '/rooms')).body.rooms.map((x) => x.id).sort();
  r = await api(OWNA, 'GET', '/rooms', null, asHostel(hostelB));
  check('owner + X-Hostel-Id of other hostel -> still own rooms', r.status === 200 && JSON.stringify(r.body.rooms.map((x) => x.id).sort()) === JSON.stringify(roomsOfA), r.body);
  r = await api(OWNA, 'POST', '/rooms', { room_no: 'HDR-1', capacity: 1, rent_per_bed: 100 }, asHostel(hostelB));
  r = await db.query("SELECT hostel_id FROM rooms WHERE room_no = 'HDR-1'");
  check('owner + X-Hostel-Id: room created in OWN hostel', r.rows.length === 1 && r.rows[0].hostel_id === hostelA, r.rows);
  r = await api(OWNA, 'GET', `/residents/${resA}`, null, asHostel(hostelB));
  check('owner + header can still read own resident', r.status === 200, r);
  const bRoom = (await db.query('SELECT id FROM rooms WHERE hostel_id = $1 LIMIT 1', [hostelB])).rows[0].id;
  r = await api(OWNA, 'DELETE', `/rooms/${bRoom}`, null, asHostel(hostelB));
  check('owner + header cannot delete other hostel room', r.status === 404, r);
  await api(OWNA, 'DELETE', `/rooms/${(await db.query("SELECT id FROM rooms WHERE room_no = 'HDR-1'")).rows[0].id}`);

  // Superadmin can work in any hostel with the header
  r = await api(ADMIN, 'GET', '/rooms', null, asHostel(hostelA));
  check('superadmin + header A -> A rooms', r.status === 200 && JSON.stringify(r.body.rooms.map((x) => x.id).sort()) === JSON.stringify(roomsOfA), r.body);
  r = await api(ADMIN, 'GET', '/dashboard?month=2026-12', null, asHostel(hostelA));
  check('superadmin + header A -> A dashboard', r.status === 200 && r.body.occupancy.total_beds === 4 && r.body.occupancy.filled_beds === 3, r.body);
  r = await api(ADMIN, 'GET', `/residents/${resA}`, null, asHostel(hostelB));
  check('superadmin + header B cannot read A resident (scoped)', r.status === 404, r);
  r = await api(ADMIN, 'POST', '/rooms', { room_no: 'B-2', floor: 2, capacity: 2, rent_per_bed: 3000 }, asHostel(hostelB));
  check('superadmin creates room in B', r.status === 201, r);
  const bRoom2 = r.body.id;
  r = await api(ADMIN, 'POST', '/residents', { name: 'Divya', phone: '9876500001', room_id: bRoom2, join_date: '2026-12-01', monthly_rent: 3000 }, asHostel(hostelB));
  check('superadmin adds resident in B', r.status === 201, r);
  r = await api(ADMIN, 'POST', '/payments/generate', { month: '2026-12' }, asHostel(hostelB));
  check('superadmin generates rent in B', r.status === 201 || r.status === 200, r);
  r = await db.query("SELECT params, link FROM notifications WHERE user_id = $1 AND type = 'CHANGED_BY_ADMIN' ORDER BY id", [OWNB]);
  check('superadmin actions in B notify owner B (one per action)', r.rows.length === 3 && r.rows.map((n) => `${n.params.area}:${n.params.action}`).join(',') === 'rooms:add,residents:add,payments:add' && r.rows[0].link === '/rooms', r.rows);
  r = await db.query("SELECT COUNT(*)::int n FROM notifications WHERE type = 'CHANGED_BY_ADMIN' AND user_id <> $1", [OWNB]);
  check("owners' own changes and admin reads create no admin-change notifications", r.rows[0].n === 0, r.rows[0]);
  r = await api(ADMIN, 'GET', '/rules', null, asHostel(hostelB));
  check('superadmin reads B rules', r.status === 200 && r.body.length === 5, r.body);
  r = await api(ADMIN, 'GET', '/rooms', null, asHostel(999999));
  check('superadmin + unknown hostel -> 404', r.status === 404, r);
  r = await api(ADMIN, 'GET', '/rooms', null, { 'X-Hostel-Id': 'abc' });
  check('superadmin + bad hostel id -> 400', r.status === 400, r);
  r = await api(ADMIN, 'POST', '/hostel', { name: 'Admin PG' });
  check('superadmin cannot use owner-only /api/hostel', r.status === 403, r);

  // Hostels list / detail
  r = await api(ADMIN, 'GET', '/admin/hostels');
  const listA = r.body.find((h) => h.id === hostelA);
  check('admin hostels list', r.status === 200 && r.body.length === 2 && listA.owner.full_name === 'Owner A2' && listA.rooms === 2 && listA.beds === 4 && listA.filled === 3 && listA.active_residents === 3, r.body);
  r = await api(ADMIN, 'GET', `/admin/hostels/${hostelB}`);
  check('admin hostel detail', r.status === 200 && r.body.rooms === 3 && r.body.residents === 1 && r.body.payments === 1, r.body);
  r = await api(ADMIN, 'GET', '/admin/hostels/999999');
  check('admin hostel detail unknown -> 404', r.status === 404, r);
  r = await api(ADMIN, 'PUT', `/admin/hostels/${hostelB}`, { name: 'Moonlight PG 2', phone: '12' });
  check('admin edit hostel validation', r.status === 400, r);
  r = await api(ADMIN, 'PUT', `/admin/hostels/${hostelB}`, { name: 'Moonlight PG 2', city: 'Pune' });
  check('admin edit hostel', r.status === 200 && r.body.hostel.name === 'Moonlight PG 2' && r.body.hostel.city === 'Pune', r);
  r = await api(OWNA, 'GET', '/admin/hostels');
  check('owner cannot list hostels', r.status === 403, r);

  // ================= Notifications: daily job, push, list =================
  // Now: hostel A Dec 2026 -> Asha 5000 + Chitra 5000 still due; hostel B Dec 2026 -> Divya 3000 due.
  const cron = (date, secret = 'test-cron-secret') =>
    fetch(`http://localhost:5099/api/cron/daily${date ? `?date=${date}` : ''}`, {
      headers: secret ? { Authorization: `Bearer ${secret}` } : {},
    }).then(async (x) => ({ status: x.status, body: await x.json() }));
  const countType = async (userId, type) =>
    (await db.query('SELECT COUNT(*)::int n FROM notifications WHERE user_id = $1 AND type = $2', [userId, type])).rows[0].n;

  r = await cron('2026-12-05', 'wrong-secret');
  check('cron with wrong CRON_SECRET -> 401', r.status === 401, r);
  r = await cron('2026-12-05', null);
  check('cron without secret -> 401', r.status === 401, r);
  r = await cron('2026-13-45');
  check('cron bad date -> 400', r.status === 400 && r.body.code === 'INVALID_DATE', r);

  r = await api(OWNA, 'PUT', '/hostel', { name: 'Sunrise PG Main', city: 'Hyd', rent_due_day: 29 });
  check('rent due day 29 -> 400 INVALID_RENT_DUE_DAY', r.status === 400 && r.body.code === 'INVALID_RENT_DUE_DAY', r);
  r = await api(OWNA, 'PUT', '/hostel', { name: 'Sunrise PG Main', city: 'Hyd', rent_due_day: 10 });
  check('owner sets rent due day 10', r.status === 200 && r.body.hostel.rent_due_day === 10, r);
  r = await api(OWNA, 'PUT', '/hostel', { name: 'Sunrise PG Main', city: 'Hyd' });
  check('hostel update without rent due day keeps it', r.body.hostel.rent_due_day === 10, r.body);
  r = await api(OWNA, 'GET', '/me');
  check('GET /me returns hostel rent_due_day and notify_push', r.body.hostel.rent_due_day === 10 && r.body.profile.notify_push === true, r.body);

  // Push: two devices for owner A, one of them is no longer valid
  r = await api(OWNA, 'GET', '/push/public-key');
  check('push public key', r.status === 200 && r.body.key === 'test-public-key', r);
  r = await api(OWNA, 'POST', '/push/subscribe', { endpoint: 'http://not-https.example/x', keys: { p256dh: 'p', auth: 'a' } });
  check('push subscribe validation', r.status === 400 && r.body.code === 'INVALID_SUBSCRIPTION', r);
  r = await api(OWNA, 'POST', '/push/subscribe', { endpoint: 'https://push.example/ok-a', keys: { p256dh: 'p1', auth: 'a1' } });
  check('push subscribe', r.status === 201 && r.body.notify_push === true, r);
  await api(OWNA, 'POST', '/push/subscribe', { endpoint: 'https://push.example/gone-a', keys: { p256dh: 'p2', auth: 'a2' } });
  await api(OWNA, 'POST', '/push/subscribe', { endpoint: 'https://push.example/ok-a', keys: { p256dh: 'p1', auth: 'a1' } });
  r = await db.query('SELECT COUNT(*)::int n FROM push_subscriptions WHERE user_id = $1', [OWNA]);
  check('same device subscribed twice is saved once', r.rows[0].n === 2, r.rows[0]);

  // Due day of B (5): only B is reminded (A's due day is 10)
  pushes.length = 0;
  r = await cron('2026-12-05');
  check('cron on B due day: 1 reminder', r.status === 200 && r.body.created === 1 && r.body.date === '2026-12-05', r);
  r = await db.query("SELECT params, link FROM notifications WHERE user_id = $1 AND type = 'RENT_DUE_REMINDER'", [OWNB]);
  check('B reminder: 1 resident, 3000 due, Dec, link to Rent due tab', r.rows.length === 1 && r.rows[0].params.count === 1 && r.rows[0].params.amount === 3000 && r.rows[0].params.month === '2026-12' && r.rows[0].link === '/payments?month=2026-12&status=due', r.rows);
  check('no push for owner B (no device)', pushes.length === 0, pushes);
  r = await cron('2026-12-05');
  check('cron twice the same day: no duplicates', r.status === 200 && r.body.created === 0 && (await countType(OWNB, 'RENT_DUE_REMINDER')) === 1, r);
  r = await cron('2026-12-08');
  check('cron 3 days after the due day: second reminder', r.body.created === 1 && (await countType(OWNB, 'RENT_DUE_REMINDER')) === 2, r);

  // Due day of A (10): reminder + push to A's devices; the dead device is removed
  r = await cron('2026-12-10');
  check('cron on A due day: 1 reminder', r.body.created === 1, r);
  r = await db.query("SELECT params FROM notifications WHERE user_id = $1 AND type = 'RENT_DUE_REMINDER'", [OWNA]);
  check('A reminder: 2 residents, 10000 due', r.rows.length === 1 && r.rows[0].params.count === 2 && r.rows[0].params.amount === 10000, r.rows);
  check('push sent to both devices with text in the user language', pushes.length === 2 && pushes.every((p) => p.title === 'Rent due' && p.body === '2 residents have not paid rent for December 2026 (₹10,000 due).' && p.link === '/payments?month=2026-12&status=due'), pushes);
  r = await db.query('SELECT endpoint FROM push_subscriptions WHERE user_id = $1', [OWNA]);
  check('device that answered 410 is removed', r.rows.length === 1 && r.rows[0].endpoint === 'https://push.example/ok-a', r.rows);

  // A month with no balance -> no reminder
  r = await cron('2027-01-10');
  check('no balance -> no reminder', r.body.created === 0 && (await countType(OWNA, 'RENT_DUE_REMINDER')) === 1, r);

  // 1st of the month: rent not generated (both hostels have active residents, no Jan rent)
  pushes.length = 0;
  await api(OWNA, 'PUT', '/me', { language: 'te' });
  r = await cron('2027-01-01');
  check('1st of month: RENT_NOT_GENERATED for hostels without rent', r.body.created === 2 && (await countType(OWNA, 'RENT_NOT_GENERATED')) === 1 && (await countType(OWNB, 'RENT_NOT_GENERATED')) === 1, r);
  check('push text in Telugu for a Telugu user', pushes.length === 1 && pushes[0].title === 'అద్దె జనరేట్ చేయండి' && pushes[0].body.includes('జనవరి 2027'), pushes);
  await api(OWNA, 'PUT', '/me', { language: 'en' });
  r = await cron('2027-01-01');
  check('1st of month twice: no duplicates', r.body.created === 0, r);

  // Push off: device removed, no more pushes, but in-app notifications still created
  r = await api(OWNA, 'DELETE', '/push/subscribe', { endpoint: 'https://push.example/ok-a' });
  check('push unsubscribe', r.status === 200 && r.body.notify_push === false, r);
  r = await db.query('SELECT (SELECT COUNT(*)::int FROM push_subscriptions WHERE user_id = $1) AS subs, (SELECT notify_push FROM profiles WHERE id = $1) AS on', [OWNA]);
  check('unsubscribe removes the device and turns push off', r.rows[0].subs === 0 && r.rows[0].on === false, r.rows[0]);

  // List, paging, unread count, read, read all, delete (owner A: approved + 2 reminders)
  r = await api(OWNA, 'GET', '/notifications/unread-count');
  check('unread count', r.status === 200 && r.body.count === 3, r.body);
  r = await api(OWNA, 'GET', '/notifications?limit=2');
  check('list newest first, paged', r.body.notifications.length === 2 && r.body.has_more === true && r.body.notifications[0].type === 'RENT_NOT_GENERATED' && r.body.notifications[0].params.month === '2027-01', r.body);
  const firstPage = r.body.notifications;
  r = await api(OWNA, 'GET', `/notifications?limit=2&before=${firstPage[1].id}`);
  check('older page with "before"', r.body.notifications.length === 1 && r.body.has_more === false && r.body.notifications[0].type === 'ACCOUNT_APPROVED', r.body);
  r = await api(OWNA, 'GET', '/notifications?limit=500');
  check('limit too big -> 400', r.status === 400, r);
  r = await api(OWNA, 'PATCH', `/notifications/${firstPage[0].id}/read`);
  r = await api(OWNA, 'GET', '/notifications/unread-count');
  check('mark one read', r.body.count === 2, r.body);
  r = await api(OWNA, 'PATCH', '/notifications/read-all');
  check('mark all read', r.status === 200 && r.body.updated === 2, r.body);
  r = await api(OWNA, 'GET', '/notifications/unread-count');
  check('unread count after read all', r.body.count === 0, r.body);
  r = await api(OWNA, 'DELETE', `/notifications/${firstPage[0].id}`);
  check('delete own notification', r.status === 200, r);
  r = await api(OWNA, 'GET', '/notifications');
  check('deleted notification gone; other users untouched', r.body.notifications.length === 2 && (await countType(ADMIN, 'NEW_OWNER_SIGNUP')) === 1, r.body);
  r = await api(null, 'GET', '/notifications');
  check('notifications need login', r.status === 401, r);

  // Create owner
  const newOwner = { full_name: 'Owner C', phone: '9000000004', email: 'C@X.com', password: 'secret123', status: 'approved' };
  r = await api(ADMIN, 'POST', '/admin/owners', { ...newOwner, password: 'short' });
  check('create owner: weak password -> 400', r.status === 400, r);
  r = await api(ADMIN, 'POST', '/admin/owners', { ...newOwner, password: 'abcdefgh' });
  check('create owner: password needs a number -> 400', r.status === 400, r);
  r = await api(ADMIN, 'POST', '/admin/owners', { ...newOwner, phone: '123' });
  check('create owner: phone -> 400', r.status === 400, r);
  r = await api(ADMIN, 'POST', '/admin/owners', { ...newOwner, email: 'not-an-email' });
  check('create owner: email -> 400', r.status === 400, r);
  r = await api(ADMIN, 'POST', '/admin/owners', { ...newOwner, status: 'blocked' });
  check('create owner: status -> 400', r.status === 400, r);
  r = await api(ADMIN, 'POST', '/admin/owners', newOwner);
  check('create owner', r.status === 201 && r.body.owner.status === 'approved' && r.body.owner.email === 'c@x.com' && r.body.owner.role === 'owner', r);
  const OWNC = r.body.owner.id;
  r = await api(ADMIN, 'POST', '/admin/owners', { ...newOwner, email: 'c@x.com' });
  check('create owner: duplicate email -> 409', r.status === 409, r);
  r = await api(OWNC, 'GET', '/me');
  check('created owner can use the app', r.status === 200 && r.body.profile.status === 'approved' && r.body.hostel === null, r.body);

  // Create hostel for an owner
  r = await api(ADMIN, 'POST', '/admin/hostels', { owner_id: OWNA, name: 'Second' });
  check('admin create hostel for owner who has one -> 409', r.status === 409, r);
  r = await api(ADMIN, 'POST', '/admin/hostels', { owner_id: OWNC, name: '' });
  check('admin create hostel validation', r.status === 400, r);
  r = await api(ADMIN, 'POST', '/admin/hostels', { owner_id: OWNC, name: 'Comfort PG', city: 'Chennai', phone: '9000000044', address: 'Street 4' });
  check('admin create hostel for owner C', r.status === 201 && r.body.hostel.owner.id === OWNC, r);
  const hostelC = r.body.hostel.id;
  r = await api(OWNC, 'GET', '/rules');
  check('owner C sees own hostel + default rules', r.status === 200 && r.body.length === 5, r.body);
  await api(ADMIN, 'POST', '/rooms', { room_no: 'C1', capacity: 2, rent_per_bed: 5000 }, asHostel(hostelC));

  // Edit owner (email also changes in Auth; rolled back if Auth refuses)
  r = await api(ADMIN, 'PUT', `/admin/owners/${OWNC}`, { full_name: 'Owner C2', phone: '9000000005', email: 'a@x.com' });
  check('edit owner: email used by another account -> 409', r.status === 409, r);
  r = await db.query('SELECT full_name, email FROM profiles WHERE id = $1', [OWNC]);
  check('edit owner: profile rolled back after Auth refused', r.rows[0].full_name === 'Owner C' && r.rows[0].email === 'c@x.com', r.rows[0]);
  r = await api(ADMIN, 'PUT', `/admin/owners/${OWNC}`, { full_name: 'Owner C2', phone: '9000000005', email: 'c2@x.com' });
  check('edit owner', r.status === 200 && r.body.owner.full_name === 'Owner C2' && r.body.owner.email === 'c2@x.com', r);
  r = await db.query('SELECT email FROM auth.users WHERE id = $1', [OWNC]);
  check('edit owner: Auth email updated', r.rows[0].email === 'c2@x.com', r.rows[0]);

  // Set password
  r = await api(ADMIN, 'POST', `/admin/owners/${OWNC}/password`, { password: '12345678' });
  check('set password: rule -> 400', r.status === 400, r);
  r = await api(ADMIN, 'POST', `/admin/owners/${OWNC}/password`, { password: 'newpass99' });
  check('set password', r.status === 200 && passwords[OWNC] === 'newpass99', r);

  // Self protection
  r = await api(ADMIN, 'PATCH', `/admin/owners/${ADMIN}/role`, { role: 'owner' });
  check('superadmin cannot demote self', r.status === 400, r);
  r = await api(ADMIN, 'DELETE', `/admin/owners/${ADMIN}`);
  check('superadmin cannot delete self', r.status === 400, r);
  r = await api(ADMIN, 'PATCH', `/admin/owners/${ADMIN}/status`, { status: 'blocked' });
  check('superadmin cannot block self', r.status === 400, r);
  r = await db.query('SELECT role, status FROM profiles WHERE id = $1', [ADMIN]);
  check('superadmin unchanged after self attempts', r.rows[0].role === 'superadmin' && r.rows[0].status === 'approved', r.rows[0]);

  // Roles
  r = await api(ADMIN, 'PATCH', `/admin/owners/${OWNB}/role`, { role: 'superadmin' });
  check('blocked account cannot be made superadmin', r.status === 400, r);
  r = await api(ADMIN, 'PATCH', `/admin/owners/${OWNA}/role`, { role: 'superadmin' });
  check('make owner A superadmin', r.status === 200 && r.body.owner.role === 'superadmin', r);
  r = await api(OWNA, 'GET', '/admin/stats');
  check('new superadmin can use admin api', r.status === 200, r);
  r = await api(ADMIN, 'DELETE', `/admin/owners/${OWNA}`);
  check('superadmin account must be made owner before delete', r.status === 400, r);
  r = await api(OWNA, 'PATCH', `/admin/owners/${ADMIN}/status`, { status: 'blocked' });
  check('a superadmin can block another superadmin when 2 exist', r.status === 200, r);
  r = await api(ADMIN, 'GET', '/admin/stats');
  check('blocked superadmin loses access', r.status === 403, r);
  // Only OWNA is an approved superadmin now: the guard refuses to remove them
  const adminCtl = require(path.join(BACKEND, 'src/controllers/adminController.js'));
  let guardError = null;
  try { await adminCtl.assertNotLastSuperadmin(adapter, OWNA, null); } catch (e) { guardError = e; }
  check('last superadmin cannot be removed (guard)', guardError && guardError.status === 400 && /at least one superadmin/.test(guardError.message), guardError && guardError.message);
  r = await api(OWNA, 'PATCH', `/admin/owners/${OWNA}/role`, { role: 'owner' });
  check('last superadmin cannot demote self', r.status === 400, r);
  r = await api(OWNA, 'PATCH', `/admin/owners/${ADMIN}/status`, { status: 'approved' });
  check('unblock superadmin', r.status === 200, r);
  r = await api(ADMIN, 'PATCH', `/admin/owners/${OWNA}/role`, { role: 'owner' });
  check('make A owner again', r.status === 200 && r.body.owner.role === 'owner', r);
  r = await api(OWNA, 'GET', '/admin/stats');
  check('demoted account loses admin access', r.status === 403, r);
  r = await api(OWNA, 'GET', '/rooms');
  check('demoted account works as owner again', r.status === 200, r);
  r = await api(ADMIN, 'GET', '/admin/owners');
  check('owners list includes role', r.body.find((o) => o.id === ADMIN).role === 'superadmin' && r.body.find((o) => o.id === OWNC).hostel_id === hostelC, r.body);

  // Stats across all hostels
  r = await api(ADMIN, 'GET', '/admin/stats');
  check('admin stats totals', r.status === 200 && r.body.total_hostels === 3 && r.body.total_beds === 11 && r.body.filled_beds === 4 && r.body.total_residents === 4 && typeof r.body.total_due === 'number', r.body);

  // Delete hostel removes all its data
  const before = { rooms: await countIn('rooms', hostelB), residents: await countIn('residents', hostelB), payments: await countIn('payments', hostelB), rules: await countIn('rules', hostelB) };
  check('hostel B has data before delete', before.rooms === 3 && before.residents === 1 && before.payments === 1 && before.rules === 5, before);
  r = await api(ADMIN, 'DELETE', `/admin/hostels/${hostelB}`);
  check('delete hostel B', r.status === 200 && r.body.deleted.rooms === 3 && r.body.deleted.residents === 1 && r.body.deleted.payments === 1, r);
  const after = { rooms: await countIn('rooms', hostelB), residents: await countIn('residents', hostelB), payments: await countIn('payments', hostelB), rules: await countIn('rules', hostelB) };
  r = await db.query('SELECT COUNT(*)::int n FROM hostels WHERE id = $1', [hostelB]);
  check('delete hostel removed hostel, rooms, residents, payments, rules', r.rows[0].n === 0 && Object.values(after).every((n) => n === 0), after);
  r = await db.query('SELECT COUNT(*)::int n FROM profiles WHERE id = $1', [OWNB]);
  check('delete hostel keeps the owner account', r.rows[0].n === 1, r.rows[0]);
  check('hostel A untouched', (await countIn('rooms', hostelA)) === 2 && (await countIn('residents', hostelA)) === 3, null);
  r = await api(ADMIN, 'DELETE', `/admin/hostels/${hostelB}`);
  check('delete hostel again -> 404', r.status === 404, r);

  // Delete owner removes account + hostel + data (cascade)
  r = await api(ADMIN, 'DELETE', `/admin/owners/${OWNC}`);
  check('delete owner C', r.status === 200, r);
  r = await db.query(`SELECT (SELECT COUNT(*)::int FROM auth.users WHERE id = $1) AS users,
                             (SELECT COUNT(*)::int FROM profiles WHERE id = $1) AS profiles,
                             (SELECT COUNT(*)::int FROM hostels WHERE id = $2) AS hostels,
                             (SELECT COUNT(*)::int FROM rooms WHERE hostel_id = $2) AS rooms,
                             (SELECT COUNT(*)::int FROM rules WHERE hostel_id = $2) AS rules`, [OWNC, hostelC]);
  check('delete owner cascades to profile, hostel, rooms, rules', Object.values(r.rows[0]).every((n) => n === 0), r.rows[0]);
  r = await api(ADMIN, 'DELETE', `/admin/owners/${OWNC}`);
  check('delete owner again -> 404', r.status === 404, r);

  r = await db.query("SELECT COUNT(*)::int n FROM pg_tables WHERE schemaname='public' AND rowsecurity");
  check('RLS on all 9 tables (incl. notifications, push_subscriptions)', r.rows[0].n === 9, r.rows[0]);
  r = await db.query("SELECT has_function_privilege('anon', 'public.add_default_rules(int)', 'EXECUTE') AS can");
  check('anon cannot execute add_default_rules', r.rows[0].can === false, r.rows[0]);

  console.log(fails === 0 ? '\nALL PASSED' : `\n${fails} FAILED`);
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
