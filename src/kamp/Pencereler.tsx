import { useState, type ReactNode } from 'react';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { kisaTarih } from '../ortak/tarih';
import { servis, type Kamp, type KampVerisi, type KampVideosu, type KaymaNedeni } from '../servis';
import { Uyari } from '../koc/Cerceve';
import type { KampYaz } from './Kamplar';
import { baglantiTuru, durum, enCokTempo, oburleri, ogrencisi, sinavi, tempoDegistir } from './mantik';

interface P { v: KampVerisi; k: Kamp; yaz: KampYaz; kapat: () => void }

const Vazgec = ({ kapat }: { kapat: () => void }) => <Bag className="duz" onClick={kapat}>Vazgeç</Bag>;

/** Tek seçimlik satırlar. */
export function Secim<T extends string | number>({ ad, liste, secili, sec }: { ad: string; liste: { deger: T; yazi: string; alt?: ReactNode; kapali?: boolean }[]; secili?: T; sec: (t: T) => void }) {
  return (
    <fieldset className="cipler tam">
      <legend className="gorunmez">{ad}</legend>
      {liste.map((x) => (
        <label key={x.deger}>
          <input type="radio" name={ad} checked={x.deger === secili} disabled={x.kapali} onChange={() => sec(x.deger)} />
          <span>{x.yazi}{x.alt && <small>{x.alt}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function SorPenceresi({ v, k, kapat, gonder }: Omit<P, 'yaz'> & { gonder: (mesaj: string) => void }) {
  const { takilan, ogrenci } = durum(v, k);
  const [mesaj, setMesaj] = useState(`Merhaba ${ogrenci.ad}. ${takilan?.konu} ${takilan?.no}. videoda takılmışsın. Hangi dakikada ya da hangi soruda takıldın?`);
  const [uyari, setUyari] = useState('');
  return (
    <Pencere ust={ogrenci.ad} baslik="Takıldığı yeri sor" kapat={kapat} gonder={() => (mesaj.trim() ? gonder(mesaj.trim()) : setUyari('Önce mesajını yaz.'))}>
      <p>Öğrencinle yazışman veliye kapalıdır.</p>
      <label className="yazi">Mesajın<textarea rows={4} value={mesaj} onChange={(e) => setMesaj(e.target.value)} /></label>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">Gönder</Dugme>
      <Vazgec kapat={kapat} />
    </Pencere>
  );
}

export function YerinePenceresi({ oturum, v, k, video, yaz, kapat }: P & { oturum: Oturum; video: KampVideosu }) {
  const [baglanti, setBaglanti] = useState('');
  const islem = useIslem();
  const kaydet = () => {
    if (baglantiTuru(baglanti) !== 'tek') return islem.uyar(baglanti.trim() ? 'Bu tek bir YouTube videosunun bağlantısı değil.' : 'Önce bağlantıyı yapıştır.');
    void islem.calistir(() => servis.videolariGetir(oturum, { baglanti: baglanti.trim() }), (l) => {
      const yeni = l && (l.videolar[0] ?? l.konusuz[0]);
      if (!yeni) return islem.uyar('Bu video açılmıyor. Başka bir bağlantı dene.');
      const { dk, id } = yeni;
      yaz({ ...k, videolar: k.videolar.map((x) => (x.id === video.id ? { ...x, id, dk, izleme: 'izleme' in yeni ? yeni.izleme : undefined, acilmiyor: undefined } : x)) }, `Yeni video kondu, ${dk} dk.`);
      kapat();
    });
  };
  return (
    <Pencere ust={ogrencisi(v, k).ad} baslik={`${video.konu} ${video.no}. videonun yerine`} kapat={kapat} gonder={kaydet}>
      <p>Aynı konudan bir videonun bağlantısını yapıştır. Sırası ve testi değişmez.</p>
      <label className="yazi">Yeni videonun bağlantısı<input type="url" autoComplete="off" placeholder="Buraya yapıştır" value={baglanti} onChange={(e) => { setBaglanti(e.target.value); islem.temizle(); }} /></label>
      <Uyari>{islem.uyari?.metin ?? ''}</Uyari>
      <Dugme type="submit" kapali={islem.mesgul}>{islem.mesgul ? 'Getiriliyor…' : 'Kaydet'}</Dugme>
      <Vazgec kapat={kapat} />
    </Pencere>
  );
}

const NEDENLER: KaymaNedeni[] = ['Koç yanıtı beklendi', 'Program yenilendi', 'Okul yoğundu'];

export function NedenPenceresi({ v, k, yaz, kapat }: P) {
  const { hesap, asti } = durum(v, k);
  const [neden, setNeden] = useState(k.neden);
  const kaydet = () => {
    yaz({ ...k, neden, nedenBitis: hesap.bitis, ...(asti && { enGec: hesap.enGec }) }, asti ? 'Yeni tarih onaylandı. İlk tarih de duruyor.' : 'Neden kaydedildi.');
    kapat();
  };
  return (
    <Pencere ust={`${ogrencisi(v, k).ad} · yeni tarih ${kisaTarih(hesap.bitis)}`} baslik="Tarih neden kaydı?" kapat={kapat} gonder={kaydet}>
      <p>Velisi haftalık özette okur. Sağlık ya da aile nedeni yazılmaz.</p>
      <Secim ad="Neden" liste={NEDENLER.map((x) => ({ deger: x, yazi: x }))} secili={neden} sec={setNeden} />
      <Dugme type="submit">{asti ? 'Yeni tarihi onayla' : 'Kaydet'}</Dugme>
      <Vazgec kapat={kapat} />
    </Pencere>
  );
}

export function TempoPenceresi({ v, k, yaz, kapat }: P) {
  const o = ogrencisi(v, k);
  const enCok = enCokTempo(v.ayar, o, oburleri(v, o.id, k.id));
  const sinav = sinavi(v, o);
  const [tempo, setTempo] = useState(Math.min(k.tempo, enCok));
  const bitis = (t: number) => {
    const yeni = { ...k, tempo: t, durdu: undefined };
    return durum({ ...v, kamplar: v.kamplar.map((x) => (x.id === k.id ? yeni : x)) }, yeni).hesap.bitis;
  };
  const kaydet = () => {
    if (tempo < 1) return;
    if (tempo !== k.tempo || k.durdu) yaz(tempoDegistir(v, k, tempo), `Haftada ${tempo} video oldu. İlk tarih de duruyor.`);
    kapat();
  };
  return (
    <Pencere ust={o.ad} baslik="Haftada kaç video?" kapat={kapat} gonder={kaydet}>
      <p>{enCok < 1 ? 'Haftada yer yok. Önce öbür kampını durdur.' : k.durdu ? `Öbür kampıyla birlikte haftada en çok ${enCok} video sığıyor.` : 'Toplam görev artmaz; kamp büyürse öbür derslerin yeri azalır.'}</p>
      <Secim
        ad="Haftada kaç video?"
        secili={tempo}
        sec={setTempo}
        liste={[1, 2, 3, 4].map((t) => {
          const b = t <= enCok ? bitis(t) : null;
          const gec = !!b && b >= sinav.gun;
          return { deger: t, yazi: `${t} video, ${t} test`, alt: !b ? 'Haftaya sığmıyor' : gec ? `${sinav.ad}’den sonraya kalır` : `Tahmini bitiş ${kisaTarih(b)}`, kapali: !b || gec };
        })}
      />
      <Dugme type="submit" kapali={tempo < 1}>Kaydet</Dugme>
      <Vazgec kapat={kapat} />
    </Pencere>
  );
}

export function DurdurPenceresi({ v, k, yaz, kapat }: P) {
  const { bitti, ogrenci } = durum(v, k);
  return (
    <Pencere ust={ogrenci.ad} baslik="Kamp durdurulsun mu?" kapat={kapat} gonder={() => { yaz({ ...k, durdu: true }, 'Kamp durduruldu.'); kapat(); }}>
      <p>Kalan videolar programa önerilmez. Biten {bitti} video ve test sonuçları kaybolmaz. İstediğin zaman sürdürebilirsin.</p>
      <Dugme type="submit">Kampı durdur</Dugme>
      <Vazgec kapat={kapat} />
    </Pencere>
  );
}
