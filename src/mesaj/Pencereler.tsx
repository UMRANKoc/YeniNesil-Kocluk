import { useRef, useState, type ReactNode } from 'react';
import { iyelik, saate, yonelme } from '../ortak/metin';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { DENEME, KuralHatasi, servis, type DuyuruGrubu, type Mesaj, type MesajEki, type Yazisma } from '../servis';
import { alanlar, aramaSozu, ayniGun, doldur, GORUSME_YAZISI, gunYazisi, kisi, saatYazisi, SABLON_ADLARI, SABLONLAR, veliUyarilir, type SablonAdi } from './mantik';
import { mesajKimligi, useMesajlar } from './MesajSaglayici';
import { ACIL_OGRENCI, GORUSME_KOC, YALNIZ } from './metinler';
import type { Rol } from './Yazisma';

export type MesajAcik =
  | { tur: 'yalniz' | 'saat' | 'gorus' | 'ek' | 'sablon' }
  | { tur: 'konus'; bitti?: boolean }
  | { tur: 'ara'; id: string }
  | { tur: 'sorum'; id: string }
  | { tur: 'duzelt' | 'yanlis'; mesaj: Mesaj };

interface Ortak {
  y: Yazisma;
  rol: Rol;
  kapat: () => void;
  setAcik: (a: MesajAcik) => void;
  bildir: (m: string) => void;
  bildirim: ReactNode;
  gonder: (yazi: string, ek?: { sorum?: string; gorusme?: boolean }) => void;
  gec?: (id: string) => void;
}

const Kapat = ({ sec, ad = 'Vazgeç' }: { sec: () => void; ad?: string }) => <Bag className="duz" onClick={sec}>{ad}</Bag>;
const Uyari = ({ metin }: { metin: string }) => <p role="alert" className="dikkat" hidden={!metin}>{metin}</p>;
const Acil = ({ children }: { children: string }) => <p className="uyari">{children}</p>;
const Alinti = ({ children }: { children: string }) => <p className="alinti">{children}</p>;

export function MesajPenceresi({ acik, ...p }: Ortak & { acik: MesajAcik }) {
  switch (acik.tur) {
    case 'yalniz':
      return (
        <Pencere baslik="Yalnızsan" kapat={p.kapat}>
          <Acil>{YALNIZ}</Acil>
          <Dugme bos onClick={() => p.setAcik({ tur: 'konus', bitti: !!p.y.konus })}>Koçumla konuşmak istiyorum</Dugme>
          <Kapat sec={p.kapat} ad="Kapat" />
        </Pencere>
      );
    case 'konus': return <Konus {...p} bitti={acik.bitti} />;
    case 'saat': return <SaatSec {...p} />;
    case 'sorum': return <Sorum {...p} id={acik.id} />;
    case 'duzelt': return <Duzelt {...p} mesaj={acik.mesaj} />;
    case 'yanlis': return <Yanlis {...p} mesaj={acik.mesaj} />;
    case 'ara': return <Ara {...p} id={acik.id} />;
    case 'gorus':
      return (
        <Pencere ust={`${p.y.ogrenci} · ${p.y.sinif}`} baslik="Bugün görüşeceğim" kapat={p.kapat}>
          <p>{GORUSME_KOC}</p>
          <p>Sen onaylayınca öğrenciye şu yazı gider:</p>
          <Alinti>{GORUSME_YAZISI}</Alinti>
          <Dugme onClick={() => { p.gonder(GORUSME_YAZISI, { gorusme: true }); p.kapat(); }}>Onayla ve gönder</Dugme>
          <Kapat sec={p.kapat} />
        </Pencere>
      );
    case 'ek': return <EkSec {...p} />;
    case 'sablon': return <Sablon {...p} />;
  }
}

/** Haber sıraya girmez: gitmediyse öğrenci bunu hemen bilir. */
export function Konus({ y, kapat, bitti }: Pick<Ortak, 'y' | 'kapat'> & { bitti?: boolean }) {
  const k = useMesajlar();
  const islem = useIslem();
  const [adim, setAdim] = useState<'sor' | 'bitti' | 'gitmedi'>(bitti ? 'bitti' : 'sor');
  const soz = aramaSozu(k.veri!.ayar, y.konus ?? k.simdi);
  const haberVer = async () => {
    if (islem.mesgul) return;
    islem.calistir(async () => {
      try {
        if (!navigator.onLine) return null;
        return await servis.mesajYaz(k.hesap, { tur: 'konus', yazisma: y.id, an: Date.now() });
      } catch {
        return null;
      }
    }, (v) => {
      if (v) k.al(v);
      setAdim(v ? 'bitti' : 'gitmedi');
    });
  };
  if (k.veri!.kocIzinli)
    return (
      <Pencere baslik={`${k.veri!.koc} izinli. Şu an bakan yok.`} kapat={kapat}>
        <p>Beklemen gerekmesin: güvendiğin bir yetişkine şimdi söyle.</p>
        <Acil>{YALNIZ}</Acil>
        <Kapat sec={kapat} ad="Kapat" />
      </Pencere>
    );
  if (adim === 'sor')
    return (
      <Pencere baslik="Koçun seni arayacak." kapat={kapat}>
        <p>Nedenini yazman gerekmez. Annene babana otomatik bildirim gitmez.</p>
        <Dugme kapali={islem.mesgul} onClick={haberVer}>{islem.mesgul ? 'Haber gidiyor…' : 'Haber ver'}</Dugme>
        <Kapat sec={kapat} />
      </Pencere>
    );
  const gitti = adim === 'bitti';
  return (
    <Pencere baslik={gitti ? 'Koçuna haber verdik.' : 'Haber gitmedi, internet yok.'} kapat={kapat}>
      {gitti && <p>{soz < k.simdi ? 'Arama gecikti. Koçuna hatırlattık.' : `En geç ${gunYazisi(soz, k.simdi)} ${saate(saatYazisi(soz))} kadar arayacak.`}</p>}
      <Acil>{ACIL_OGRENCI}</Acil>
      <Acil>{YALNIZ}</Acil>
      {!gitti && <Dugme kapali={islem.mesgul} onClick={haberVer}>{islem.mesgul ? 'Haber gidiyor…' : 'Yeniden dene'}</Dugme>}
      <Kapat sec={kapat} ad="Kapat" />
    </Pencere>
  );
}

function SaatSec({ kapat, gonder }: Ortak) {
  const { simdi, veri } = useMesajlar();
  const [secim, setSecim] = useState('');
  const [uyari, setUyari] = useState('');
  // Şimdiden en az yarım saat sonrası, koçun çalışma saati içinde.
  const saatler: string[] = [];
  for (let t = Math.ceil((simdi + 1_800_000) / 1_800_000) * 1_800_000; saatler.length < 4; t += 3_600_000) {
    if (!ayniGun(t, simdi) || Number(saatYazisi(t).replace('.', '')) > veri!.ayar.kapanis * 100) break;
    if (Number(saatYazisi(t).slice(0, 2)) >= veri!.ayar.acilis) saatler.push(saatYazisi(t));
  }
  const bitir = (yazi: string) => { gonder(yazi, { gorusme: true }); kapat(); };
  if (!saatler.length)
    return (
      <Pencere baslik="Bugün için uygun saat kalmadı." kapat={kapat}>
        <p>Yarın aramasını isteyebilirsin. Şimdi konuşman gerekiyorsa “Şimdi ara”yı seç.</p>
        <Dugme onClick={() => bitir('Yarın ararsan uygun.')}>Yarın arasın</Dugme>
        <Kapat sec={kapat} />
      </Pencere>
    );
  return (
    <Pencere baslik="Hangi saatte arasın?" kapat={kapat} gonder={() => (secim ? bitir(`Bugün ${secim} uygun.`) : setUyari('Önce bir saat seç.'))}>
      <Secim ad="Bugün" liste={saatler} deger={secim} sec={(s) => { setSecim(s); setUyari(''); }} />
      <Uyari metin={uyari} />
      <Dugme type="submit">Koçuma bildir</Dugme>
      <Kapat sec={kapat} />
    </Pencere>
  );
}

function Secim<T extends string>({ ad, liste, deger, sec }: { ad: string; liste: readonly T[]; deger?: T | ''; sec: (d: T) => void }) {
  return (
    <fieldset className="cipler">
      <legend>{ad}</legend>
      {liste.map((s) => <label key={s}><input type="radio" name={ad} checked={deger === s} onChange={() => sec(s)} /><span>{s}</span></label>)}
    </fieldset>
  );
}

function Sorum({ rol, id, kapat, gonder }: Ortak & { id: string }) {
  const siz = rol === 'veli';
  const { veri } = useMesajlar();
  const [yazi, setYazi] = useState('');
  const [uyari, setUyari] = useState('');
  return (
    <Pencere
      baslik={siz ? 'Hangi sorunuz kaldı?' : 'Hangi sorun kaldı?'}
      kapat={kapat}
      gonder={() => {
        if (!yazi.trim()) return setUyari(siz ? 'Önce kalan soruyu yazın.' : 'Önce kalan soruyu yaz.');
        gonder(yazi.trim(), { sorum: id });
        kapat();
      }}
    >
      <p>{siz ? yonelme(veri!.koc) : 'Koçuna'} yeniden açılır, yanıt süresi baştan başlar.</p>
      <label className="yazi">{siz ? 'Kalan sorunuz' : 'Kalan sorun'}<textarea rows={3} maxLength={2000} value={yazi} onChange={(e) => { setYazi(e.target.value); setUyari(''); }} /></label>
      <Uyari metin={uyari} />
      <Dugme type="submit">Gönder</Dugme>
      <Kapat sec={kapat} />
    </Pencere>
  );
}

function Duzelt({ y, rol, mesaj, kapat, bildir }: Ortak & { mesaj: Mesaj }) {
  const k = useMesajlar();
  const [yazi, setYazi] = useState(mesaj.yazi);
  const [uyari, setUyari] = useState('');
  function kaydet() {
    if (!yazi.trim()) return setUyari('Mesaj boş kalamaz.');
    if (yazi.trim() === mesaj.yazi) return kapat();
    // Düzeltme süreli olduğu için sıraya girmez.
    if (k.gitmiyor) return setUyari(rol === 'veli' ? 'Düzeltmek için internet gerekiyor. Yazınız duruyor.' : 'Düzeltmek için internet gerekiyor. Yazın duruyor.');
    if (Date.now() - mesaj.an > k.veri!.ayar.duzeltDakika * 60_000) return setUyari(`Düzeltme süresi doldu. İlk ${k.veri!.ayar.duzeltDakika} dakika içinde düzeltilir.`);
    k.yaz({ tur: 'duzelt', yazisma: y.id, id: mesaj.id, an: Date.now(), yazi: yazi.trim() });
    kapat();
    bildir('Mesaj düzeltildi.');
  }
  return (
    <Pencere baslik="Mesajı düzelt" kapat={kapat} gonder={kaydet}>
      <p>İlk hâli kayıtta kalır, karşı taraf da görebilir.</p>
      <label className="yazi">Mesaj<textarea rows={4} maxLength={2000} value={yazi} onChange={(e) => { setYazi(e.target.value); setUyari(''); }} /></label>
      <Uyari metin={uyari} />
      <Dugme type="submit">Kaydet</Dugme>
      <Kapat sec={kapat} />
    </Pencere>
  );
}

function Yanlis({ y, mesaj, kapat, bildir }: Ortak & { mesaj: Mesaj }) {
  const k = useMesajlar();
  return (
    <Pencere ust={kisi(y)} baslik="Bu mesajı geri çekelim mi?" kapat={kapat}>
      <Alinti>{mesaj.yazi || mesaj.ekler?.map((e) => e.ad).join(', ') || ''}</Alinti>
      <p>Okunmuş olabilir. Öğrenciyi ilgilendiriyorsa ona söyle.</p>
      <p>Yerinde “Bu mesaj geri çekildi” yazar. Aslı yalnız kayıtta durur.</p>
      <Dugme onClick={() => { k.yaz({ tur: 'geriCek', yazisma: y.id, id: mesaj.id }); kapat(); bildir(k.gitmiyor ? 'Bağlanınca geri çekilecek. O zamana dek karşı taraf görür.' : 'Mesaj geri çekildi.'); }}>Yanlış kişiye gitti, geri çek</Dugme>
      <Kapat sec={kapat} />
    </Pencere>
  );
}

export function Ara({ id, kapat, bildir, bildirim }: Pick<Ortak, 'kapat' | 'bildir' | 'bildirim'> & { id: string }) {
  const k = useMesajlar();
  const [sonuc, setSonuc] = useState(false);
  const y = k.veri!.yazismalar.find((x) => x.id === id)!;
  const ust = `${y.ogrenci} · ${y.sinif}`;
  const gorustum = () => { k.yaz({ tur: 'gorustu', yazisma: id, an: Date.now() }, true); kapat(); };
  if (!sonuc)
    return (
      <Pencere ust={ust} baslik="Bugün görüş" kapat={kapat}>
        <p>{GORUSME_KOC}</p>
        <Dugme
          onClick={() => {
            if (DENEME) bildir('Deneme sürümünde arama başlamaz.');
            else location.href = 'tel:' + y.telefon?.replace(/\s/g, '');
            setSonuc(true);
          }}
        >
          Ara
        </Dugme>
        <Dugme className="secenek" onClick={gorustum}>Yüz yüze görüştüm</Dugme>
        <Kapat sec={kapat} ad="Kapat" />
      </Pencere>
    );
  return (
    <Pencere ust={ust} baslik="Görüşebildin mi?" kapat={kapat}>
      <p>Görüştüm demeden bu satır kapanmaz.</p>
      <Dugme onClick={gorustum}>Görüştüm</Dugme>
      <Dugme
        className="secenek"
        onClick={() => {
          k.yaz({ tur: 'ulasilamadi', yazisma: id, id: mesajKimligi(), an: Date.now() });
          kapat();
          bildir(k.gitmiyor ? `İnternet gelince ${yonelme(y.ogrenci)} yazacağız.` : `${yonelme(y.ogrenci)} aradığını yazdık.`);
        }}
      >
        Ulaşamadım
      </Dugme>
      <Kapat sec={kapat} ad="Kapat" />
      {bildirim}
    </Pencere>
  );
}

function EkSec({ y, rol, kapat }: Ortak) {
  const k = useMesajlar();
  const siz = rol === 'veli';
  const { ekMb, ekSayisi } = k.veri!.ayar;
  const foto = useRef<HTMLInputElement>(null);
  const pdf = useRef<HTMLInputElement>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [uyari, setUyari] = useState('');
  const [gitmeyen, setGitmeyen] = useState<File[]>([]);
  const iptal = useRef(false);
  const vazgec = () => { iptal.current = true; kapat(); };

  async function yukle(dosyalar: File[]) {
    if (!dosyalar.length || yukleniyor) return;
    setUyari('');
    setGitmeyen([]);
    if (k.taslak(y.id).ekler.length + dosyalar.length > ekSayisi) return setUyari(`En çok ${ekSayisi} dosya eklenebilir.`);
    if (dosyalar.some((d) => !/\.(jpe?g|png|heic|heif|pdf)$/i.test(d.name) && !/^image\/(jpeg|png|heic|heif)$|pdf$/.test(d.type))) return setUyari('Yalnız fotoğraf (JPG, PNG, HEIC) ve PDF eklenebilir.');
    if (dosyalar.some((d) => d.size > ekMb * 1_000_000)) return setUyari(`Bir dosya en çok ${ekMb} MB olabilir.`);
    setYukleniyor(true);
    const kalan = [...dosyalar];
    try {
      while (kalan.length) {
        const ek: MesajEki = await servis.mesajEkiYukle(k.hesap, kalan[0]);
        if (iptal.current) return;
        k.taslakYaz(y.id, (t) => ({ ekler: [...t.ekler, ek] }));
        kalan.shift();
      }
      kapat();
    } catch (e) {
      setYukleniyor(false);
      if (e instanceof KuralHatasi) return setUyari(e.message);
      setGitmeyen(kalan);
      setUyari(siz ? 'Dosya gitmedi. Yazınız duruyor.' : 'Dosya gitmedi. Yazın duruyor.');
    }
  }
  const secici = (ref: typeof foto, accept: string) => <input ref={ref} type="file" hidden multiple accept={accept} onChange={(e) => { void yukle([...(e.target.files ?? [])]); e.target.value = ''; }} />;
  return (
    <Pencere baslik="Dosya ekle" kapat={vazgec}>
      <p>Fotoğraf veya PDF. Bir dosya en çok {ekMb} MB, bir mesajda en çok {ekSayisi} dosya. Fotoğraftaki konum bilgisi silinir.</p>
      {DENEME && <p className="soluk">Deneme sürümünde dosya hiçbir yere gitmez, yalnız adı görünür.</p>}
      {yukleniyor && <p role="status"><strong>Dosya yükleniyor…</strong></p>}
      <Uyari metin={uyari} />
      {gitmeyen.length > 0 && <Dugme onClick={() => yukle(gitmeyen)}>{siz ? 'Yeniden deneyin' : 'Yeniden dene'}</Dugme>}
      {!yukleniyor && (
        <>
          <Dugme bos={gitmeyen.length > 0} onClick={() => foto.current?.click()}>{siz ? 'Fotoğraf seçin' : 'Fotoğraf seç'}</Dugme>
          <Dugme bos onClick={() => pdf.current?.click()}>{siz ? 'PDF seçin' : 'PDF seç'}</Dugme>
        </>
      )}
      <Kapat sec={vazgec} />
      {secici(foto, 'image/jpeg,image/png,image/heic,image/heif')}
      {secici(pdf, 'application/pdf,.pdf')}
    </Pencere>
  );
}

const ORNEK: Record<string, string> = { Konu: 'Paragraf', Gün: 'Cuma', Saat: '16.30', Ders: 'Matematik', Sayı: '2' };

function Sablon({ y, kapat, gec, bildir }: Ortak) {
  const k = useMesajlar();
  const [ad, setAd] = useState<SablonAdi | ''>('');
  const [d, setD] = useState<Record<string, string>>({});
  const [uyari, setUyari] = useState('');
  const ogrenci = k.veri!.yazismalar.find((x) => !x.veli && x.ogrenciId === y.ogrenciId);
  const kilitli = !!y.veli && ad === 'Ödev uyarısı' && !veliUyarilir(ogrenci, y);
  const metin = ad && SABLONLAR[y.veli ? 'veli' : 'ogrenci'][ad];
  const alan = alanlar(metin);
  function koy() {
    const bos = alan.find((a) => !d[a]?.trim());
    if (bos) return setUyari(`[${bos}] boş kaldı.`);
    k.taslakYaz(y.id, (t) => ({ yazi: (t.yazi ? t.yazi + '\n' : '') + doldur(metin, d) }));
    kapat();
  }
  return (
    <Pencere ust={'Alıcı: ' + kisi(y)} baslik="Şablon seç" kapat={kapat} gonder={koy}>
      <Secim ad="Şablon" liste={SABLON_ADLARI} deger={ad} sec={(s) => { setAd(s); setUyari(''); }} />
      {kilitli ? (
        <>
          <p>Önce {yonelme(y.ogrenci)} haber ver. Velisi sonra öğrensin.</p>
          <Dugme onClick={() => { kapat(); if (ogrenci) gec?.(ogrenci.id); else bildir(`${iyelik(y.ogrenci)} yazışması yok.`); }}>{yonelme(y.ogrenci)} yaz</Dugme>
        </>
      ) : ad && (
        <>
          {alan.map((a) => <label className="yazi" key={a}>{a}<input type="text" autoComplete="off" maxLength={80} placeholder={'Örnek: ' + ORNEK[a]} value={d[a] ?? ''} onChange={(e) => { const deger = e.target.value; setD((o) => ({ ...o, [a]: deger })); setUyari(''); }} /></label>)}
          <Alinti>{doldur(metin, d)}</Alinti>
          <Uyari metin={uyari} />
          <Dugme type="submit">Yazıya koy</Dugme>
        </>
      )}
      <Kapat sec={kapat} />
    </Pencere>
  );
}

const GRUPLAR: [DuyuruGrubu, string][] = [['hepsi', 'Hepsi'], ['dershaneli', 'Dershaneye gidenler'], ['dershanesiz', 'Gitmeyenler']];

export function DuyuruPenceresi({ kapat }: { kapat: () => void }) {
  const k = useMesajlar();
  const [adim, setAdim] = useState<'kime' | 'yaz' | 'on'>('kime');
  const [kime, setKime] = useState<'veli' | 'ogrenci'>('veli');
  const [grup, setGrup] = useState<DuyuruGrubu>('hepsi');
  // Yarım duyuru pencere kapansa da durur.
  const { yazi } = k.taslak('duyuru');
  const [uyari, setUyari] = useState('');
  const sayi = k.veri!.alicilar![kime][grup];
  const e = kime === 'veli' ? 'veliye' : 'öğrenciye';
  const grupAdi = GRUPLAR.find(([g]) => g === grup)![1];
  if (adim === 'kime')
    return (
      <Pencere ust="Duyuru" baslik="Kime gidecek?" kapat={kapat}>
        <Secim ad="Alıcı" liste={['Veliler', 'Öğrenciler']} deger={kime === 'veli' ? 'Veliler' : 'Öğrenciler'} sec={(s) => setKime(s === 'Veliler' ? 'veli' : 'ogrenci')} />
        <Secim ad="Grup" liste={GRUPLAR.map(([, ad]) => ad)} deger={grupAdi} sec={(s) => setGrup(GRUPLAR.find(([, ad]) => ad === s)![0])} />
        <Dugme onClick={() => setAdim('yaz')}>Devam et</Dugme>
        <Kapat sec={kapat} />
      </Pencere>
    );
  if (adim === 'yaz')
    return (
      <Pencere ust="Duyuru" baslik="Duyuruyu yaz" kapat={kapat} gonder={() => (yazi.trim() ? setAdim('on') : setUyari('Önce duyuruyu yaz.'))}>
        <p>Ad, net, ödev uyarısı, kutlama yazma.</p>
        <label className="yazi">Duyuru<textarea rows={4} maxLength={500} value={yazi} onChange={(o) => { const deger = o.target.value; setUyari(''); k.taslakYaz('duyuru', () => ({ yazi: deger })); }} /></label>
        <Uyari metin={uyari} />
        <Dugme type="submit">Önizle</Dugme>
        <Kapat sec={() => setAdim('kime')} ad="Geri" />
      </Pencere>
    );
  return (
    <Pencere ust="Duyuru" baslik={`Bu yazı ${sayi} ${e} gidecek.`} kapat={kapat}>
      <p>{kime === 'veli' ? 'Öğrencilere gitmeyecek. Veliler' : 'Velilere gitmeyecek. Öğrenciler'} birbirini görmez. Yanıtlar sana özel gelir.{grup !== 'hepsi' && ` Grup: ${grupAdi}.`}</p>
      <Alinti>{yazi}</Alinti>
      <Uyari metin={uyari} />
      <Dugme
        onClick={() => {
          if (k.gitmiyor) return setUyari('İnternet yok. Duyuru gitmedi, yazın duruyor.');
          k.yaz({ tur: 'duyuru', id: mesajKimligi(), kime, grup, yazi: yazi.trim() }, true);
          k.taslakYaz('duyuru', () => ({ yazi: '' }));
          kapat();
        }}
      >
        {sayi} {e} gönder
      </Dugme>
      <Kapat sec={() => setAdim('yaz')} ad="Geri" />
    </Pencere>
  );
}
