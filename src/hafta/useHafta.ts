import type { Oturum } from '../ortak/oturum';
import { useIsKuyrugu, type IsKaynagi } from '../ortak/useIsKuyrugu';
import { servis, type HaftaIsi, type HaftamBilgisi } from '../servis';
import { uygula } from './mantik';

const KAYNAK: IsKaynagi<HaftamBilgisi, HaftaIsi> = { ad: 'hafta', kuyruk: 'hafta-kuyrugu', oku: servis.haftamOku, yaz: servis.haftamYaz, uygula };

export const useHafta = (oturum: Oturum) => useIsKuyrugu(oturum, KAYNAK);
export type HaftaDefteri = ReturnType<typeof useHafta>;
