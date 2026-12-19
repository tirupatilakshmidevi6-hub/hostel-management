// Supabase admin client (service role key). BACKEND ONLY - never send this key to the frontend.
// Used to verify the access token sent by the frontend, and by superadmin routes to
// create / edit / delete login accounts (auth.admin.*).
//
// If SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are missing, creating the client would throw while
// the app is loading (on Vercel that shows up only as a crashed function). Instead we export a
// stand-in that throws a clear error when it is used; app.js also answers every request with a
// clear "not configured" message in that case.
const { createClient } = require('@supabase/supabase-js');

function notConfigured() {
  return new Proxy(
    {},
    {
      get() {
        throw new Error('Supabase is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
      },
    }
  );
}

const supabaseAdmin =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : notConfigured();

module.exports = supabaseAdmin;
