// Giriş, davet bağlantısı ve şifre yenileme. Tarayıcının kendi başına yapmaması gereken her adım burada.
// Sıralar supabase/README.md "Kurarken" bölümündedir. Yanıtlar src/servis/tipler.ts ile aynı biçimdedir.
//
// İlkeler: şifre ve kod günlüğe yazılmaz. Var olmayan kullanıcı adı, yanlış şifreyle aynı yanıtı aynı sürede alır.
// Koçun ilk adımda aldığı yarım oturum tarayıcıya verilmez, şifrelenmiş "islem" içinde gider.

import bcrypt from 'bcryptjs';
import { sifreDuzelt, sifreUygun } from '../_shared/sifre.ts';

const ADRES = Deno.env.get('SUPABASE_URL')!;
const GIZLI: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
/** Sitenin adresi, virgülle birden çok olabilir. Boşsa hiçbir site çağıramaz. */
const SITELER = (Deno.env.get('SITE_ADRESI') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
/** Yanıt süresi, kullanıcı adının kayıtlı olup olmadığını ele vermesin. */
const EN_AZ_SURE = Number(Deno.env.get('GIRIS_EN_AZ_MS') ?? 700);
const ISLEM_SURESI = 10 * 60_000;

/** Tarayıcıya yalnız bu sözcük döner, ayrıntı dönmez. */
class Red extends Error {
  constructor(readonly neden: 'oturum' | 'gecersiz' | 'sifre' | 'yetki' | 'istek', readonly kod = 400) { super(neden); }
}

/** iz: oturum kapandıktan sonra nedenini sorabilmek için. Hiçbir veri açmaz. */
type Jeton = { erisim: string; yenileme: string; bitis: number; iz: string };
type Hesap = { kullaniciAdi: string; rol: string; surum: number; jeton: Jeton };
type Istek = { govde: Record<string, unknown>; ip: string; yetki: string };

// ---------------------------------------------------------------- Supabase ile konuşma

async function cagir(yol: string, gonder: { method?: string; govde?: unknown; yetki?: string; ip?: string; sema?: string }) {
  const y = await fetch(ADRES + yol, {
    method: gonder.method ?? 'POST',
    headers: {
      apikey: GIZLI,
      Authorization: `Bearer ${gonder.yetki ?? GIZLI}`,
      'Content-Type': 'application/json',
      ...(gonder.sema && { 'Content-Profile': gonder.sema }),
      ...(gonder.ip && { 'Sb-Forwarded-For': gonder.ip }),
    },
    body: gonder.govde === undefined ? undefined : JSON.stringify(gonder.govde),
  });
  const metin = await y.text();
  return { tamam: y.ok, kod: y.status, veri: metin ? JSON.parse(metin) : null };
}

/** Yalnız sunucunun çağırabildiği veritabanı işlemi. */
async function vt<T>(ad: string, p: Record<string, unknown> = {}): Promise<T> {
  const y = await cagir('/rest/v1/rpc/' + ad, { govde: p, sema: 'sunucu' });
  // 42501: kural izin vermedi.
  if (!y.tamam) throw y.veri?.code === '42501' ? new Red('gecersiz') : new Error(`${ad}: ${y.veri?.code} ${y.veri?.message}`);
  return y.veri as T;
}

type Oturum = { access_token: string; refresh_token: string; expires_in: number };
const jetonla = async (id: string, v: Oturum): Promise<Jeton> => ({
  erisim: v.access_token,
  yenileme: v.refresh_token,
  bitis: Date.now() + v.expires_in * 1000,
  iz: await kilitle({ tur: 'iz', id, an: sifreAni(v.access_token)! }, 45 * 24 * 60 * 60_000),
});

/** Jetonun içindeki bilgi. Yalnız imzası oturumuDogrula ile denetlenmişse güvenilir. */
function icerik(jeton: string): { amr?: { method: string; timestamp: number }[] } {
  const b = jeton.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))));
}

/** Şifreyle girilen an. */
function sifreAni(jeton: string) {
  const an = Math.min(...(icerik(jeton).amr ?? []).filter((a) => a.method === 'password').map((a) => a.timestamp));
  return Number.isFinite(an) ? new Date(an * 1000).toISOString() : null;
}

async function oturumuDogrula(yetki: string) {
  if (!yetki) throw new Red('oturum', 401);
  const y = await cagir('/auth/v1/user', { method: 'GET', yetki });
  if (!y.tamam) throw new Red('oturum', 401);
  const oturumAni = sifreAni(yetki);
  if (!oturumAni) throw new Red('oturum', 401);
  return { id: y.veri.id as string, eposta: y.veri.email as string, oturumAni };
}

const sifreyleGir = (email: string, password: string, ip: string) => cagir('/auth/v1/token?grant_type=password', { govde: { email, password }, ip });

type Kimlik = { kullanici_adi: string; rol: string; durum: string; ad: string; cocuklar: string[] | null };
const kimlik = async (id: string) => (await vt<Kimlik[]>('kimlik', { p_hesap: id }))[0];

const metin = (g: Record<string, unknown>, ad: string, enCok = 200) => {
  const v = g[ad];
  if (typeof v !== 'string' || !v || v.length > enCok) throw new Red('istek');
  return v;
};

// ---------------------------------------------------------------- şifreli "islem"

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64Coz = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const anahtar = crypto.subtle.digest('SHA-256', new TextEncoder().encode('giris-islemi:' + GIZLI))
  .then((h) => crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['encrypt', 'decrypt']));

type Islem = { tur: 'kod'; id: string; jeton: string; etken: string } | { tur: 'bildir'; id: string } | { tur: 'iz'; id: string; an: string };

async function kilitle(islem: Islem, sure = ISLEM_SURESI) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ham = new TextEncoder().encode(JSON.stringify({ ...islem, son: Date.now() + sure }));
  const v = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await anahtar, ham));
  return `${b64(iv)}.${b64(v)}`;
}

async function ac<T extends Islem['tur']>(tur: T, kilitli: string): Promise<Extract<Islem, { tur: T }>> {
  try {
    const [iv, v] = kilitli.split('.').map(b64Coz);
    const i = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await anahtar, v)));
    if (i.tur === tur && i.son > Date.now()) return i;
  } catch { /* bozuk ya da başkasının */ }
  throw new Red('gecersiz');
}

// ---------------------------------------------------------------- bekleme

/** Cihazın adresi yalnız özet olarak saklanır. */
async function ozet(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(GIZLI + s));
  return b64(new Uint8Array(h)).slice(0, 32);
}

type Deneme = { izin: boolean; bekle_bitis: string | null };
/** Denemeyi baştan sayar. Ad + cihaz için sınır 5, cihaz değiştirene karşı yalnız ad için 50. */
async function dene(ne: string, kim: string, ip: string) {
  const anahtarlar = [await ozet(`${ne}|${kim}|${ip}`), await ozet(`${ne}|${kim}`)];
  let bitis: string | null = null;
  for (const [i, p_anahtar] of anahtarlar.entries()) {
    const [d] = await vt<Deneme[]>('giris_dene', { p_anahtar, p_sinir: i ? 50 : 5 });
    if (!d.izin) return { sonuc: bekle(d.bekle_bitis!) };
    if (d.bekle_bitis && (!bitis || d.bekle_bitis > bitis)) bitis = d.bekle_bitis;
  }
  return {
    sonuc: null,
    uymadi: () => (bitis ? bekle(bitis) : { tur: 'uymadi' as const }),
    dogru: () => Promise.all(anahtarlar.map((p_anahtar) => vt('giris_dogru', { p_anahtar }))),
  };
}
const bekle = (an: string) => {
  const bitis = Date.parse(an);
  return { tur: 'bekle' as const, bekleme: { bitis, dakika: Math.max(1, Math.ceil((bitis - Date.now()) / 60_000)) } };
};

// Adı düzeltmeyi veritabanı da yapar; burada aynı ad aynı sayaca düşsün diye yapılır.
const HARF: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
const adDuzelt = (s: string) => s.normalize('NFC').trim().toLocaleLowerCase('tr').replace(/[ışğüöçâîû]/g, (h) => HARF[h]);

// ---------------------------------------------------------------- oturum açma

async function oturumVer(id: string, v: Oturum): Promise<Hesap> {
  const k = await kimlik(id);
  if (k?.durum !== 'acik') throw new Red('gecersiz');
  return { kullaniciAdi: k.kullanici_adi, rol: k.rol, surum: 0, jeton: await jetonla(id, v) };
}

/** Koç ve yöneticinin ikinci adımı. İlk girişte doğrulama uygulaması kurulur. */
async function ikinciAdim(id: string, jeton: string, etkenler: { id: string; status: string }[] = []) {
  const hazir = etkenler.find((e) => e.status === 'verified');
  if (hazir) return { tur: 'kod' as const, islem: await kilitle({ tur: 'kod', id, jeton, etken: hazir.id }) };
  // Yarım kalmış kurulum yenisini engeller.
  for (const e of etkenler) await cagir('/auth/v1/factors/' + e.id, { method: 'DELETE', yetki: jeton });
  const y = await cagir('/auth/v1/factors', { yetki: jeton, govde: { factor_type: 'totp', friendly_name: 'telefon', issuer: 'Yeni Nesil Koçluk' } });
  if (!y.tamam) throw new Error('etken: ' + y.veri?.error_code);
  const { qr_code, secret, uri } = y.veri.totp;
  return {
    tur: 'kod' as const,
    islem: await kilitle({ tur: 'kod', id, jeton, etken: y.veri.id }),
    kur: { resim: qr_code.startsWith('<') ? 'data:image/svg+xml;utf8,' + encodeURIComponent(qr_code) : qr_code, anahtar: secret, adres: uri },
  };
}

const ISLER: Record<string, (i: Istek) => Promise<unknown>> = {
  async giris({ govde, ip }) {
    const ad = adDuzelt(metin(govde, 'ad', 80));
    const sifre = sifreDuzelt(metin(govde, 'sifre'));
    const d = await dene('sifre', ad, ip);
    if (d.sonuc) return d.sonuc;
    // Ad yoksa da şifre sorulur ki yanıt aynı yoldan geçsin.
    const eposta = (await vt<string | null>('teknik_adres', { p_kullanici_adi: ad })) ?? `${crypto.randomUUID()}@giris.invalid`;
    const y = await sifreyleGir(eposta, sifre, ip);
    if (!y.tamam) {
      if (y.kod === 429 || y.kod >= 500) throw new Error('giriş: ' + y.kod);
      const [e] = await vt<{ hesap_id: string; ozet: string; degisti_at: string }[]>('eski_sifre_oku', { p_kullanici_adi: ad });
      if (e && (await bcrypt.compare(sifre, e.ozet))) return { tur: 'eski', an: e.degisti_at, islem: await kilitle({ tur: 'bildir', id: e.hesap_id }) };
      return d.uymadi();
    }
    const id = y.veri.user.id as string;
    const k = await kimlik(id);
    if (k?.durum !== 'acik') return d.uymadi();
    await d.dogru();
    if (k.rol === 'koc' || k.rol === 'yonetici') return ikinciAdim(id, y.veri.access_token, y.veri.user.factors);
    return { tur: 'tamam', hesap: await oturumVer(id, y.veri) };
  },

  async kod({ govde, ip }) {
    const i = await ac('kod', metin(govde, 'islem', 6000));
    const d = await dene('kod', i.id, ip);
    if (d.sonuc) return d.sonuc;
    const c = await cagir(`/auth/v1/factors/${i.etken}/challenge`, { yetki: i.jeton, govde: {}, ip });
    if (!c.tamam) throw new Error('ikinci adım: ' + c.kod);
    const y = await cagir(`/auth/v1/factors/${i.etken}/verify`, { yetki: i.jeton, ip, govde: { challenge_id: c.veri.id, code: metin(govde, 'kod', 6) } });
    if (!y.tamam) {
      if (y.kod === 429 || y.kod >= 500) throw new Error('ikinci adım: ' + y.kod);
      return d.uymadi();
    }
    await d.dogru();
    return { tur: 'tamam', hesap: await oturumVer(i.id, y.veri) };
  },

  /** Ad kayıtlı olmasa da aynı biçimde biter. */
  async istek({ govde, ip }) {
    const ad = adDuzelt(metin(govde, 'ad', 80));
    const d = await dene('istek', ad, ip);
    if (!d.sonuc) await vt('giris_istegi_yaz', { p_kullanici_adi: ad });
    return {};
  },

  async yedekKod({ govde, ip }) {
    const ad = adDuzelt(metin(govde, 'ad', 80));
    const d = await dene('yedek', ad, ip);
    if (d.sonuc) return d.sonuc;
    const jeton = await vt<string | null>('yedek_kod_dogrula', { p_kullanici_adi: ad, p_kod: metin(govde, 'kod', 40) });
    if (!jeton) return d.uymadi();
    await d.dogru();
    return { tur: 'tamam', islem: jeton };
  },

  async davetOku({ govde }) {
    const [d] = await vt<{ tur: string; durum: string; rol: string }[]>('davet_oku', { p_jeton: metin(govde, 'davet') });
    // Bozuk bağlantı da "süresi dolmuş" görünür: ikisinde de yapılacak iş aynı.
    if (!d) return { durum: 'dolmus', tur: 'ogrenci' };
    const tur = d.rol === 'ogrenci' ? (d.tur === 'ogrenci' ? 'ogrenci' : 'yenileme') : d.rol === 'veli' ? (d.tur === 'veli' ? 'veli' : 'veliYenileme') : 'koc';
    return { durum: d.durum, tur };
  },

  async davetDogrula({ govde }) {
    const davet = metin(govde, 'davet');
    const [d] = await vt<{ sonuc: string; kalan: number }[]>('davet_dogrula', { p_jeton: davet, p_yazilan: metin(govde, 'yazilan', 80) });
    if (d.sonuc === 'uymadi') return { tur: 'uymadi', kalan: d.kalan };
    if (d.sonuc === 'kod_bekliyor') return { tur: 'kodBekliyor' };
    if (d.sonuc !== 'tamam') return { tur: 'kapandi' };
    const k = await kimlik(await vt<string>('davet_hesabi', { p_jeton: davet }));
    return { tur: 'tamam', kullaniciAdi: k.kullanici_adi, ogrenciAdi: k.rol === 'veli' ? (k.cocuklar ?? []).join(' ve ') : k.ad, hitap: k.rol === 'ogrenci' ? '' : k.ad };
  },

  async davetKapat({ govde }) {
    await vt('davet_kapat', { p_jeton: metin(govde, 'davet') });
    return {};
  },

  async veliOnayla({ govde }) {
    const p_metin = await vt<string | null>('son_metin', { p_tur: 'hesap_acma' });
    // Hukukçunun onayladığı metin yayınlanmadan onay alınmaz.
    if (!p_metin) throw new Error('Yayında onay metni yok');
    await vt('veli_onayla', { p_jeton: metin(govde, 'davet'), p_metin });
    // Yoklama ayrı izindir. Verilmezse ya da metni yayında değilse hesap yine açılır.
    const p_yoklama = govde.yoklama === true && (await vt<string | null>('son_metin', { p_tur: 'yoklama' }));
    if (p_yoklama) await vt('veli_onayla', { p_jeton: metin(govde, 'davet'), p_metin: p_yoklama });
    return {};
  },

  /** davet: koçun bağlantısı ya da yedek kodun verdiği işlem. */
  sifreBelirle: ({ govde, ip }) => sifreYaz(metin(govde, 'davet'), metin(govde, 'sifre'), ip),

  /** Velinin ya da öğrencinin açık kalan kendi telefonu. */
  async cihazdanYenile({ govde, yetki, ip }) {
    const o = await oturumuDogrula(yetki);
    const sifre = metin(govde, 'sifre');
    if (!sifreUygun(sifre)) throw new Red('sifre');
    return sifreYaz(await vt<string>('cihazdan_yenile', { p_hesap: o.id, p_oturum_ani: o.oturumAni }), sifre, ip);
  },

  /** "Ben değiştirmedim" ya da "Ben belirlemedim". */
  async bildir({ govde }) {
    if (typeof govde.davet === 'string') await vt('davet_ben_belirlemedim', { p_jeton: metin(govde, 'davet') });
    else await vt('degistirmedim', { p_hesap: (await ac('bildir', metin(govde, 'islem', 6000))).id });
    return {};
  },

  /** Kod vermeden önce şifre yeniden sorulur. */
  async yedekKodAl({ govde, yetki, ip }) {
    const o = await oturumuDogrula(yetki);
    const k = await kimlik(o.id);
    const d = await dene('sifre', k.kullanici_adi, ip);
    if (d.sonuc) return d.sonuc;
    const y = await sifreyleGir(o.eposta, sifreDuzelt(metin(govde, 'sifre')), ip);
    if (!y.tamam) return d.uymadi();
    await cagir('/auth/v1/logout?scope=local', { yetki: y.veri.access_token });
    await d.dogru();
    const kod = await vt<string>('yedek_kod_uret', { p_hesap: o.id });
    return { tur: 'tamam', kod: kod.match(/.{4}/g)!.join(' ') };
  },

  /** Oturum artık bir şey göremiyorsa nedeni. Şifre değiştiyse ekranda söylenir. */
  async oturumBitti({ govde }) {
    const o = await ac('iz', metin(govde, 'iz', 6000));
    const [s] = await vt<{ an: string; yol: string }[]>('sifre_degisti_mi', { p_hesap: o.id, p_oturum_ani: o.an });
    if (!s) throw new Red('oturum', 401);
    const yol = s.yol === 'yedek' ? 'kod' : s.yol === 'cihaz' ? 'cihaz' : 'baglanti';
    return { an: s.an, yol, islem: await kilitle({ tur: 'bildir', id: o.id }, 24 * 60 * 60_000) };
  },

  /** Açık oturumda ikinci adım kodunu yeniden sorar. Yeni jetonda kodun anı yazar, veritabanı ona bakar. */
  async kodTazele({ govde, yetki, ip }) {
    const o = await oturumuDogrula(yetki);
    const d = await dene('kod', o.id, ip);
    if (d.sonuc) return d.sonuc;
    const kisi = await cagir('/auth/v1/user', { method: 'GET', yetki });
    const etken = (kisi.veri?.factors ?? []).find((e: { status: string }) => e.status === 'verified')?.id;
    if (!etken) throw new Red('yetki', 403);
    const c = await cagir(`/auth/v1/factors/${etken}/challenge`, { yetki, govde: {}, ip });
    if (!c.tamam) throw new Error('kod tazeleme: ' + c.kod);
    const y = await cagir(`/auth/v1/factors/${etken}/verify`, { yetki, ip, govde: { challenge_id: c.veri.id, code: metin(govde, 'kod', 6) } });
    if (!y.tamam) {
      if (y.kod === 429 || y.kod >= 500) throw new Error('kod tazeleme: ' + y.kod);
      return d.uymadi();
    }
    await d.dogru();
    return { tur: 'tamam', jeton: await jetonla(o.id, y.veri) };
  },

  yonetimIsi,

  // Giriş yapmamış kişinin gördüğü sayfalar. Veritabanına kendisi ulaşamaz.
  paketleriGor: ({ govde }) => vt('paketleri_gor', { p_link: typeof govde.link === 'string' ? govde.link.slice(0, 60) : null }),

  async bilgiIste({ govde, ip }) {
    const d = await dene('bilgi', ip, ip);
    if (d.sonuc) return d.sonuc;
    return { tur: 'tamam', kod: await vt<string>('bilgi_iste', { p: govde.form }) };
  },
  async bilgiSil({ govde }) {
    await vt('bilgi_sil', { p_kod: metin(govde, 'kod', 60) });
    return {};
  },
  onaySayfasi: ({ govde }) => vt('onay_sayfasi', { p_link: metin(govde, 'link', 60) }),
  onayGonder: ({ govde }) => vt('onay_gonder', { p_link: metin(govde, 'link', 60), p_yanit: govde.yanit }),
};

// ---------------------------------------------------------------- yönetim paneli

type PanelYaniti = { hal: 'tamam' | 'kod' | 'red'; neden?: string; silinecek?: string[]; link?: string; kod?: string };
/** Panel işini yöneticinin kendi oturumuyla yapar: yetkiye ve taze koda veritabanı bakar. */
async function panelde(yetki: string, p_is: Record<string, unknown>): Promise<PanelYaniti> {
  const y = await cagir('/rest/v1/rpc/yonetim_yap', { yetki, govde: { p_is } });
  if (y.tamam) return y.veri;
  if (y.kod === 401) throw new Red('oturum', 401);
  if (y.veri?.code === 'P0001' || y.veri?.code === '42501') return { hal: 'red', neden: y.veri.message };
  throw new Error('panel: ' + y.veri?.code);
}

const kisiYolu = (id: string) => '/auth/v1/admin/users/' + id;
async function kisiSil(id: string) {
  const y = await cagir(kisiYolu(id), { method: 'DELETE' });
  if (!y.tamam && y.kod !== 404) throw new Error('kişi silinemedi: ' + y.kod);
}
/** Teknik adres rastgeledir, kullanıcı adından türetilmez. */
async function kisiAc() {
  const y = await cagir('/auth/v1/admin/users', { govde: { email: `${crypto.randomUUID()}@giris.invalid`, password: crypto.randomUUID() + crypto.randomUUID().slice(0, 30), email_confirm: true } });
  if (!y.tamam) throw new Error('kişi açılamadı: ' + y.kod);
  return y.veri.id as string;
}

/** Giriş hesabına dokunan işler. Öbürlerini site doğrudan veritabanına yazar. */
async function yonetimIsi({ govde, yetki }: Istek): Promise<PanelYaniti & Record<string, unknown>> {
  const is = govde.yapilacak as Record<string, unknown> | null;
  if (!is || typeof is !== 'object' || !['hesapAc', 'girisYenile', 'veriSil'].includes(is.tur as string)) throw new Red('istek');
  const o = await oturumuDogrula(yetki);
  const s = await panelde(yetki, is);
  if (s.hal !== 'tamam') return s;
  if (is.tur === 'veriSil') {
    for (const id of s.silinecek ?? []) await kisiSil(id);
    return { hal: 'tamam' };
  }
  if (is.tur === 'girisYenile') {
    // Kaybolan telefonun doğrulaması silinir, ilk girişte yenisi kurulur.
    const y = await cagir(kisiYolu(is.id as string), { method: 'GET' });
    for (const e of y.veri?.factors ?? []) await cagir(`${kisiYolu(is.id as string)}/factors/${e.id}`, { method: 'DELETE' });
    return s;
  }
  const hesap = is.hesap as Record<string, string>;
  const velili = hesap.tur === 'ogrenci' && !!hesap.veliAd;
  const id = await kisiAc();
  const veli = velili ? await kisiAc() : null;
  let kul: string;
  try {
    kul = await vt<string>('yonetim_hesap_ac', { p_yapan: o.id, p_id: id, p_veli: veli, p_hesap: hesap });
  } catch (e) {
    for (const x of [id, veli]) if (x) await kisiSil(x);
    throw e;
  }
  // Velisi olan öğrencinin bağlantısı veli onayından sonra çıkar.
  const b = await panelde(yetki, { tur: 'ilkBaglanti', id: veli ?? id });
  return { hal: 'tamam', id, kul, [veli ? 'veliLink' : 'link']: b.link, veliKod: b.kod };
}

async function sifreYaz(jeton: string, ham: string, ip: string) {
  if (!sifreUygun(ham)) throw new Red('sifre');
  const sifre = sifreDuzelt(ham);
  const id = await vt<string | null>('davet_tut', { p_jeton: jeton });
  if (!id) throw new Red('gecersiz');
  const yaz = (password: string) => cagir('/auth/v1/admin/users/' + id, { method: 'PUT', govde: { password } });
  // Eski oturumlar da burada kapanır.
  const y = await yaz(sifre);
  if (!y.tamam) throw y.veri?.error_code === 'weak_password' ? new Red('sifre') : new Error('şifre yazılamadı: ' + y.kod);
  try {
    await vt('davet_bitir', { p_jeton: jeton });
  } catch (e) {
    // Bağlantı arada kapandı: yazılan şifre işe yaramasın.
    await yaz(crypto.randomUUID() + crypto.randomUUID().slice(0, 30));
    throw e;
  }
  const g = await sifreyleGir(y.veri.email, sifre, ip);
  if (!g.tamam) throw new Error('yeni şifreyle giriş: ' + g.kod);
  const k = await kimlik(id);
  // Koç ve yönetici ikinci adımı geçmeden giremez.
  if (k.rol === 'koc' || k.rol === 'yonetici') {
    await cagir('/auth/v1/logout?scope=local', { yetki: g.veri.access_token });
    return null;
  }
  return oturumVer(id, g.veri);
}

// ---------------------------------------------------------------- kapı

Deno.serve(async (istek) => {
  const kaynak = istek.headers.get('origin') ?? '';
  const baslik = {
    'Access-Control-Allow-Origin': SITELER.includes(kaynak) ? kaynak : SITELER[0] ?? 'null',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
    Vary: 'Origin',
  };
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: baslik });
  const yanit = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: baslik });
  const sure = new Promise((r) => setTimeout(r, EN_AZ_SURE));
  try {
    if (Number(istek.headers.get('content-length') ?? 0) > 100_000) throw new Red('istek', 413);
    if (istek.method !== 'POST') throw new Red('istek', 405);
    const govde = await istek.json().catch(() => null);
    const is = govde && typeof govde.is === 'string' && Object.hasOwn(ISLER, govde.is) ? ISLER[govde.is] : null;
    if (!is) throw new Red('istek');
    const sonuc = await is({
      govde,
      ip: (istek.headers.get('x-forwarded-for') ?? '').split(',')[0].trim(),
      yetki: (istek.headers.get('authorization') ?? '').replace(/^Bearer /, ''),
    });
    await sure;
    return yanit(sonuc);
  } catch (e) {
    await sure;
    if (e instanceof Red) return yanit({ hata: e.neden }, e.kod);
    console.error(e instanceof Error ? e.message : 'bilinmeyen hata');
    return yanit({ hata: 'sunucu' }, 500);
  }
});
