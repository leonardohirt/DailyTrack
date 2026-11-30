import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://cbkgltichrmdpptkpcha.supabase.co';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_4gqtN3xTYMaVjwyq_qXKiA_M7msBJ7G';

export const isSupabaseConfigured = () => {
  return (
    Boolean(SUPABASE_URL) &&
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('xyzcompany') &&
    Boolean(SUPABASE_ANON_KEY) &&
    SUPABASE_ANON_KEY.length > 20
  );
};

// Como usamos chaves de API e tabelas públicas sem fluxo de login por senha/token de refresh,
// desativamos o autoRefreshToken e persistSession do GoTrue/auth para evitar o erro de Native Module no Expo Go
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
