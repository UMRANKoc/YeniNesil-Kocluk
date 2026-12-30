// Bu telefonun hatırlatma izni ve tarayıcıdaki aboneliği.
// Oturumla birlikte biter: çıkış yapılınca abonelik kalkar, sunucunun elindeki adres ölür.

import { DENEME, KuralHatasi, servis, type Cihaz, type Hesap } from '../servis';
import { kalici } from './depo';
import { git } from './yol';

/** Hatırlatmayı bu telefonda açan hesap. */
const SAHIP = 'hatirlatma';

export type CihazHali =
  | 'acik'
  | 'kapali'
  /** Tarayıcının izni kapalı, site yeniden soramaz. */
  | 'engelli'
  /** iPhone yalnız ana ekrana eklenen sitede izin verir. */
  | 'anaEkran'
  | 'ortak'
  | 'desteksiz'
  | 'kurulmadi';

const kayit = async () => ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined);
const abonelik = async () => (await kayit())?.pushManager?.getSubscription() ?? null;

export async function cihazHali(o: Hesap & { cihaz: Cihaz }): Promise<CihazHali> {
  if (o.cihaz === 'ortak') return 'ortak';
  const benim = kalici.oku<string>(SAHIP) === o.kullaniciAdi;
  if (DENEME) return benim ? 'acik' : 'kapali';
  if (!('Notification' in window) || !('PushManager' in window)) return (navigator as { standalone?: boolean }).standalone === false ? 'anaEkran' : 'desteksiz';
  if (Notification.permission === 'denied') return 'engelli';
  if (!(await kayit())) return 'desteksiz';
  if (!(await servis.bildirimAnahtari(o))) return 'kurulmadi';
  return benim && Notification.permission === 'granted' && (await abonelik()) ? 'acik' : 'kapali';
}

const bayt = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function kaydol(hesap: Hesap) {
  const k = await kayit();
  if (!k) throw new KuralHatasi('Bu tarayıcıda açılamadı. Sayfayı yenileyip bir daha dene.');
  const anahtar = await servis.bildirimAnahtari(hesap);
  if (!anahtar) throw new KuralHatasi('Hatırlatmalar daha açılmadı.');
  const a = await k.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bayt(anahtar) });
  const { endpoint, keys } = a.toJSON();
  await servis.hatirlatmaCihazi(hesap, { adres: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth });
}

/** İzni tarayıcı burada sorar; dokunuşla çağrılmalıdır. */
export async function hatirlatmaAc(hesap: Hesap) {
  if (!DENEME) {
    const izin = await Notification.requestPermission();
    // Hâl yeniden okunur: "engelli" ya da hâlâ "kapali".
    if (izin !== 'granted') return;
    await kaydol(hesap);
  }
  kalici.yaz(SAHIP, hesap.kullaniciAdi);
}

/** Yerelde kapanması yeter: sunucu ilk denemede adresin bittiğini öğrenir. */
export async function hatirlatmaKapat() {
  kalici.sil(SAHIP);
  if (DENEME) return;
  const k = await kayit();
  await (await k?.pushManager?.getSubscription())?.unsubscribe();
  for (const b of (await k?.getNotifications?.()) ?? []) b.close();
}

/** Site açılınca: tarayıcı adresi değiştirdiyse sunucuya yenisi gider, ekranda kalan bildirimler kalkar. */
export async function hatirlatmaEsitle(hesap: Hesap) {
  if (DENEME || kalici.oku<string>(SAHIP) !== hesap.kullaniciAdi || Notification.permission !== 'granted') return;
  await kaydol(hesap);
  for (const b of (await (await kayit())?.getNotifications()) ?? []) b.close();
}

/** Bildirime dokununca açık olan sayfa ilgili ekrana geçer. */
export function hatirlatmayiDinle() {
  navigator.serviceWorker?.addEventListener('message', (e) => typeof e.data?.hatirlatma === 'string' && git(e.data.hatirlatma));
}
