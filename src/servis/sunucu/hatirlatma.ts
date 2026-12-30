import type { HatirlatmaAyari, Servis } from '../tipler';
import { al, vt } from './baglanti';

export const hatirlatma = {
  bildirimAnahtari: () => al<string | null>(vt.rpc('bildirim_anahtarim')),
  hatirlatmaOku: () => al<HatirlatmaAyari>(vt.rpc('hatirlatmalarim')),
  hatirlatmaYaz: (_hesap, ayar) => al<HatirlatmaAyari>(vt.rpc('hatirlatma_yaz', { p_is: { tur: 'ayar', ...ayar } })),
  hatirlatmaCihazi: async (_hesap, cihaz) => void (await al(vt.rpc('hatirlatma_yaz', { p_is: { tur: 'cihaz', ...cihaz } }))),
} satisfies Partial<Servis>;
