// Supabase client - used ONLY for authentication (sign up, login, passwords).
// All hostel data goes through the Express API (api/axios.js).
// Settings come only from the environment (frontend\.env locally, Vercel settings in production).
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Required settings that are not set (main.jsx shows a clear error screen when this is not empty)
export const missingEnv = [
  ['VITE_SUPABASE_URL', url],
  ['VITE_SUPABASE_ANON_KEY', anonKey],
  ['VITE_API_URL', import.meta.env.VITE_API_URL],
]
  .filter(([, value]) => !value)
  .map(([name]) => name);

export const supabaseConfigured = Boolean(url && anonKey);

export const supabase = supabaseConfigured ? createClient(url, anonKey) : null;
