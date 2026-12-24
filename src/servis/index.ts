import { denemeServisi } from './deneme';
import { sunucuServisi } from './sunucu';
import type { Servis } from './tipler';

/** Sunucu adresi verilmeden derlenirse uydurma verilerle çalışır, örnek hesaplar ve deneme sayfası görünür. */
export const DENEME = !import.meta.env.VITE_SUPABASE_URL;
export const servis: Servis = import.meta.env.VITE_SUPABASE_URL ? sunucuServisi : denemeServisi;
export * from './tipler';
