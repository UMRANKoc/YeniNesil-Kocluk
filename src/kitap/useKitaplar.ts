import type { Oturum } from '../ortak/oturum';
import { useIsKuyrugu, type IsKaynagi } from '../ortak/useIsKuyrugu';
import { servis, type KitapIsi, type KitaplarBilgisi } from '../servis';
import { uygula } from './mantik';

const KAYNAK: IsKaynagi<KitaplarBilgisi, KitapIsi> = { ad: 'kitaplar', kuyruk: 'kitap-kuyrugu', oku: servis.kitaplarOku, yaz: servis.kitapYaz, uygula };

export const useKitaplar = (oturum: Oturum) => useIsKuyrugu(oturum, KAYNAK);
