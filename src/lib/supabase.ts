import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://izteslzvgrtqvgybkdty.supabase.co';

export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml6dGVzbHp2Z3J0cXZneWJrZHR5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE5Mjc4MzgsImV4cCI6MjEwNzUwMzgzOH0.ggMLCcQ3BedeBoVQXpit5vx-NIxj4e1Luz4H7q44hA4';

export const MEDIA_BUCKET = 'vv-media';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export function getCelebrationOfToday(): string {
  const now = new Date();
  const d = now.getDate();
  const m = now.getMonth() + 1;
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const celebrations: Record<string, string> = {
    '1-1': 'Año Nuevo',
    '1-6': 'Día de Reyes',
    '3-19': 'San José',
    '5-1': 'Día del Trabajo',
    '7-20': 'Independencia de Colombia',
    '8-7': 'Batalla de Boyacá',
    '8-15': 'Asunción',
    '10-12': 'Día de la Raza',
    '11-1': 'Todos los Santos',
    '12-8': 'Inmaculada Concepción',
    '12-24': 'Nochebuena',
    '12-25': 'Navidad',
    '12-31': 'Fin de Año',
  };
  return `${d} ${months[m - 1]} · ${celebrations[`${m}-${d}`] || 'Día de nuestra gente'}`;
}
