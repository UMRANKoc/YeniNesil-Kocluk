import { denemeServisi } from './deneme';
import type { Servis } from './tipler';

/** Gerçek sunucu bağlanınca false olur, örnek hesaplar ve deneme sayfası kaybolur. */
export const DENEME = true;
export const servis: Servis = denemeServisi;
export * from './tipler';
