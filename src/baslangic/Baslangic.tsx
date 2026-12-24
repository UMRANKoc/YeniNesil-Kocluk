import { useState, type ReactNode } from 'react';
import { oturumKapat, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, Ekran } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { kisaTarih } from '../ortak/tarih';
import type { BaslangicBilgisi, BaslangicYaniti } from '../servis';
import { ayni, eksikler, gunDegisimi, gunListesi, dershaneFarkli, KISA_GUNLER, ozetSatirlari, secilenKitaplar, sorular, yanitsizlar, type Soru } from './mantik';
import { BaslananKitaplar, Gunler, haftaCubuklari, Kitaplar } from './Sorular';
import { useBaslangic } from './useBaslangic';

interface Yer {
  ekran: 'giris' | Soru | 'ozet' | 'bitti' | 'bekle' | 'yarida' | 'kocla';
  /** Sorunun ara adımı. */
  alt?: 'not' | 'gunler' | 'basladi';
  /** Özetten gelindi, özete döner. */
  donus?: boolean;
  uyari?: string;
}

const CEVRIMDISI = 'İnternet yok. Yanıtların bu cihazda duruyor, bağlanınca göndereceğiz.';

/** İlk programdan önceki 4-5 soru. Her soru boş geçilebilir, öğrenci yine bitirir. */
export function Baslangic({ oturum }: { oturum: Oturum }) {
  const b = useBaslangic(oturum);
  if (b.bilgi && b.yanit) return <Akis b={b} bilgi={b.bilgi} y={b.yanit} />;
  if (b.hata)
    return (
      <Ekran key="hata" baslik="Şu an açamadık" metin="Yanıtların duruyor." dip={<Bag className="duz" onClick={oturumKapat}>Çıkış yap</Bag>}>
        <Dugme onClick={b.yenile}>Yeniden dene</Dugme>
      </Ekran>
    );
  return <Ekran key="yukleniyor" baslik="Soruların geliyor…"><div aria-hidden="true" className="iskelet" /><div aria-hidden="true" className="iskelet" /></Ekran>;
}

function ilkYer(bilgi: BaslangicBilgisi, y: BaslangicYaniti, bekleyen?: string): Yer {
  if (bekleyen === 'gonder') return { ekran: 'bitti' };
  if (bilgi.gonderilen) return { ekran: 'bekle' };
  if (bilgi.kocla || bekleyen === 'kocla') return { ekran: 'kocla' };
  return { ekran: yanitsizlar(bilgi.profil, y).length === sorular(bilgi.profil).length ? 'giris' : 'yarida' };
}

function Akis({ b, bilgi, y }: { b: ReturnType<typeof useBaslangic>; bilgi: BaslangicBilgisi; y: BaslangicYaniti }) {
  const p = bilgi.profil;
  const [yer, setYer] = useState(() => ilkYer(bilgi, y, b.bekleyen));
  const [cikis, setCikis] = useState(false);
  const sira = sorular(p);
  const n = sira.indexOf(yer.ekran as Soru);
  const kalan = yanitsizlar(p, y);
  const gonderildi = !!bilgi.gonderilen || b.bekleyen === 'gonder';
  const degisti = !!bilgi.gonderilen && b.bekleyen !== 'gonder' && !ayni(p, bilgi.gonderilen, y);

  const git = (ekran: Yer['ekran'], ek?: Partial<Yer>) => setYer({ ekran, ...ek });
  const devam = () => git(kalan[0] ?? 'ozet');
  /** Yanıtı saklar, sıradaki soruya geçer. */
  const ileri = (v: Partial<BaslangicYaniti> = {}) => {
    if (Object.keys(v).length) b.degistir(v);
    const uyari = yer.ekran === 'dershane' ? gunDegisimi(p, y, { ...y, ...v }) : '';
    git(yer.donus || n === sira.length - 1 ? 'ozet' : sira[n + 1], { uyari });
  };
  /** Yanıtı saklar, aynı sorunun ara adımını açar. */
  const ara = (alt: Yer['alt'], v?: Partial<BaslangicYaniti>) => {
    if (v) b.degistir(v);
    setYer({ ...yer, alt, uyari: '' });
  };
  const gonder = () => {
    b.degistir({}, 'gonder');
    git('bitti');
  };
  const geri = () => {
    if (yer.alt) return setYer({ ...yer, alt: undefined });
    // Kitap seçip "Geri" diyenin seçimi yanıt sayılır, hepsini kaldırdıysa soru boş kalır.
    if (yer.ekran === 'kitap') {
      if (secilenKitaplar(p, y).length) y.kitap !== 'var' && b.degistir({ kitap: 'var' });
      else if (y.kitap === 'var') b.degistir({ kitap: undefined, baslanan: [], hatirlamiyor: false });
    }
    if (yer.donus) return git('ozet');
    if (yer.ekran === 'ozet') return git(gonderildi ? 'bekle' : 'gun');
    git(n > 0 ? sira[n - 1] : 'giris');
  };

  const cik = <Bag className="duz" onClick={() => (b.bekleyen ? setCikis(true) : oturumKapat())}>Çıkış yap</Bag>;
  const netYok = b.cevrimdisi && <p role="status" className="uyari">{CEVRIMDISI}</p>;
  const uyari = yer.uyari && <p role="status" className="dikkat">{yer.uyari}</p>;
  const soru = { key: yer.ekran + (yer.alt ?? ''), geri, ilerleme: [n + 1, sira.length] as [number, number] };
  const secenek = (ad: string, secili: boolean, sec: () => void) => <Dugme key={ad} className="secenek" aria-pressed={secili} onClick={sec}>{ad}</Dugme>;
  const ortak = { p, y, b, uyari, netYok, ileri, soru };

  const ekran = ((): ReactNode => {
    if (yer.alt === 'not') {
      const [baslik, metin] =
        yer.ekran === 'sinif' ? ['Koçun düzeltecek', 'Sınıfını ya da sınavını koçun değiştirir. Sen devam et.']
        : yer.ekran === 'okul' ? ['Açık lisedesin', 'Açık lise sınav haftanı koçunla konuş.']
        : yer.ekran === 'kitap' ? ['Sorun değil', 'Şimdi kitap alma, önce koçunla konuş.']
        : y.dershaneDegisti ? ['Koçuna bildireceğiz', 'Dershane günlerine koçun bakacak. Sen devam et.']
        : ['Koçundaki bilgi farklı', 'Birlikte bakacaksınız. Sen devam et.'];
      return <Ekran {...soru} baslik={baslik} metin={metin}>{netYok}<Dugme onClick={() => ileri()}>Devam et</Dugme></Ekran>;
    }
    switch (yer.ekran) {
      case 'giris':
        return (
          <Ekran
            key="giris"
            baslik="Programını birlikte kuralım"
            metin={`${sira.length} kısa soru, yaklaşık 2 dakika. Sınav değil, sonra değiştirebilirsin.`}
            ust={haftaCubuklari([3, 2, 3, 2, 3, 2, 0])}
          >
            {netYok}
            <p>Yanıtlarını koçun görür, site yöneticisi de açabilir. Velin görmez.</p>
            <Dugme onClick={devam}>Başla</Dugme>
            <Bag onClick={() => git('yarida')}>Sonra</Bag>
          </Ekran>
        );
      case 'sinif':
        return (
          <Ekran {...soru} baslik={`${p.cumle} Doğru mu?`}>
            {netYok}
            {secenek('Doğru', y.sinif === 'dogru', () => ileri({ sinif: 'dogru' }))}
            {secenek('Yanlış, koçuma bildir', y.sinif === 'yanlis', () => ara('not', { sinif: 'yanlis' }))}
          </Ekran>
        );
      case 'okul':
        return (
          <Ekran {...soru} baslik="Okul durumun ne?">
            {netYok}
            {secenek('Okula gidiyorum', y.okul === 'okul', () => ileri({ okul: 'okul' }))}
            {secenek('Açık lisedeyim', y.okul === 'acik', () => ara('not', { okul: 'acik' }))}
          </Ekran>
        );
      case 'dershane': {
        if (yer.alt === 'gunler') return <DershaneGunleri {...ortak} />;
        const koc = p.dershaneGunleri;
        if (koc)
          return (
            <Ekran
              {...soru}
              baslik={`Dershane günlerin ${gunListesi(koc)}. Doğru mu?`}
              ust={<div aria-hidden="true" className="serit-gun">{KISA_GUNLER.map((ad, g) => <span key={ad} className={koc.includes(g) ? 'dolu' : undefined}>{ad}</span>)}</div>}
            >
              {netYok}
              {secenek('Doğru', y.dershane === 'evet' && !y.dershaneDegisti, () => ileri({ dershane: 'evet', dershaneGunleri: koc, dershaneDegisti: false }))}
              {secenek('Değişti, koçuma bildir', !!y.dershaneDegisti, () => ara('not', { dershane: 'evet', dershaneGunleri: koc, dershaneDegisti: true }))}
            </Ekran>
          );
        const sec = (v: Partial<BaslangicYaniti>) => {
          const tam = { dershaneGunleri: [], gunlerBelirsiz: false, ...v };
          if (dershaneFarkli(p, { ...y, ...tam })) ara('not', tam);
          else ileri(tam);
        };
        return (
          <Ekran {...soru} baslik="Dershaneye gidiyor musun?">
            {netYok}
            {secenek('Gidiyorum', y.dershane === 'evet', () => ara('gunler'))}
            {secenek('Gitmiyorum', y.dershane === 'hayir', () => sec({ dershane: 'hayir' }))}
            {secenek('Henüz belli değil', y.dershane === 'belirsiz', () => sec({ dershane: 'belirsiz' }))}
          </Ekran>
        );
      }
      case 'kitap':
        return yer.alt === 'basladi' ? <BaslananKitaplar {...ortak} /> : <Kitaplar {...ortak} ara={ara} />;
      case 'gun':
        return <Gunler {...ortak} />;
      case 'ozet':
        return (
          <Ekran
            key="ozet"
            geri={geri}
            baslik={gonderildi ? 'Yanıtların' : 'Yanıtların doğru mu?'}
            dip={
              <>
                {uyari}
                {gonderildi && !degisti ? <Dugme bos onClick={() => git('bekle')}>Bugün'e dön</Dugme> : <Dugme onClick={gonder}>{degisti ? 'Değişikliği koçuma gönder' : 'Koçuma gönder'}</Dugme>}
              </>
            }
          >
            {netYok}
            <div className="ozet">
              {ozetSatirlari(p, y).map((s) => {
                // Gönderdikten sonra sınav, okul ve dershaneyi koç değiştirir.
                const degisir = !gonderildi || s.soru === 'kitap' || s.soru === 'gun';
                return (
                  <div key={s.soru}>
                    <div className="iki-uc">
                      <div><span>{s.ad}</span><strong>{s.deger}</strong>{(s.not || !degisir) && <small>{s.not || 'Değiştiyse koçuna yaz'}</small>}</div>
                      {degisir && <Bag className="kucuk" aria-label={`${s.ad}, değiştir`} onClick={() => git(s.soru, { donus: true })}>Değiştir</Bag>}
                    </div>
                    {s.soru === 'gun' && y.gun === 'uygun' && haftaCubuklari(p, y)}
                  </div>
                );
              })}
            </div>
          </Ekran>
        );
      case 'bitti': {
        const e = eksikler(p, y).length;
        const gitti = b.bekleyen !== 'gonder';
        return (
          <Ekran
            key="bitti"
            baslik={gitti ? 'Yanıtların koçuna gitti' : b.bekliyor ? 'Yanıtların hazır' : 'Gönderiliyor…'}
            metin={gitti ? 'Programın hazır olunca Bugün ekranında göreceksin.' : b.cevrimdisi ? CEVRIMDISI : b.bekliyor ? 'Şu an gönderemedik. Yanıtların duruyor, yeniden deniyoruz.' : undefined}
          >
            {e > 0 && <p>{e} soruyu koçunla tamamlayacaksınız.</p>}
            <Dugme onClick={() => git('bekle')}>Bugün'e geç</Dugme>
          </Ekran>
        );
      }
      case 'bekle':
        return (
          <Ekran
            key="bekle"
            baslik="Bugün"
            metin={
              degisti ? 'Son değişikliğin henüz gitmedi.'
              : b.bekleyen === 'gonder' ? 'Yanıtların bu cihazda duruyor. İnternet gelince koçuna gidecek.'
              : bilgi.programBaslangici ? `Programın hazır. ${kisaTarih(bilgi.programBaslangici)} Pazartesi başlıyor.`
              : 'Yanıtların koçuna gitti. Programın hazırlanınca burada olacak.'
            }
          >
            {bilgi.bakildi && !degisti && <p>Koçun {kisaTarih(bilgi.bakildi)} günü baktı.</p>}
            {degisti && <Dugme onClick={gonder}>Değişikliği koçuma gönder</Dugme>}
            <Dugme bos onClick={() => git('ozet')}>Yanıtlarıma bak</Dugme>
            {cik}
          </Ekran>
        );
      case 'yarida': {
        const hic = kalan.length === sira.length;
        return (
          <Ekran key="yarida" baslik={kalan.length ? `${kalan.length} soru kaldı` : 'Yanıtların gönderilmedi'} metin={hic ? 'Yanıtlayınca koçun programını hazırlamaya başlar.' : 'Yanıtların duruyor.'}>
            {netYok}
            <Dugme onClick={devam}>{hic ? 'Başla' : 'Devam et'}</Dugme>
            {kalan.length > 0 && <Dugme bos onClick={() => { b.degistir({}, 'kocla'); git('kocla'); }}>Koçumla dolduracağım</Dugme>}
            {cik}
          </Ekran>
        );
      }
      case 'kocla': {
        const gitmedi = b.bekleyen === 'kocla' && b.bekliyor;
        return (
          <Ekran key="kocla" baslik={gitmedi ? 'İsteğin henüz gitmedi' : 'Koçuna haber verdik'} metin={gitmedi ? 'Bağlanınca koçuna haber vereceğiz.' : 'Kalan soruları birlikte dolduracaksınız.'}>
            <Dugme bos onClick={devam}>Kendim dolduracağım</Dugme>
            {cik}
          </Ekran>
        );
      }
    }
  })();

  return (
    <>
      {ekran}
      {cikis && (
        <Pencere baslik="Yanıtların henüz gitmedi" kapat={() => setCikis(false)}>
          <p>Çıkarsan bu cihazdan silinir.</p>
          <Dugme onClick={() => setCikis(false)}>Kal</Dugme>
          <Dugme bos onClick={oturumKapat}>Çık</Dugme>
        </Pencere>
      )}
    </>
  );
}

export interface SoruProps {
  p: BaslangicBilgisi['profil'];
  y: BaslangicYaniti;
  b: ReturnType<typeof useBaslangic>;
  uyari: ReactNode;
  netYok: ReactNode;
  ileri: (v?: Partial<BaslangicYaniti>) => void;
  soru: { key: string; geri: () => void; ilerleme: [number, number] };
}

function DershaneGunleri({ y, netYok, ileri, soru: { key, ...soru } }: SoruProps) {
  const [gunler, setGunler] = useState(y.dershaneGunleri);
  const [uyari, setUyari] = useState('');
  const bitir = () => (gunler.length ? ileri({ dershane: 'evet', dershaneGunleri: gunler, gunlerBelirsiz: false }) : setUyari('Bir gün seç ya da “Günler belli değil”e dokun.'));
  return (
    <Ekran
      key={key}
      {...soru}
      baslik="Hangi günler?"
      metin="Dershanenin olduğu günleri işaretle."
      dip={
        <>
          {uyari && <p role="status" className="dikkat">{uyari}</p>}
          <Dugme onClick={bitir}>Devam et</Dugme>
          <Bag onClick={() => ileri({ dershane: 'evet', dershaneGunleri: [], gunlerBelirsiz: true })}>Günler belli değil</Bag>
        </>
      }
    >
      {netYok}
      <div className="cipler">
        {KISA_GUNLER.map((ad, g) => (
          <label key={ad}>
            <input type="checkbox" checked={gunler.includes(g)} onChange={() => { setUyari(''); setGunler(gunler.includes(g) ? gunler.filter((x) => x !== g) : [...gunler, g].sort()); }} />
            <span>{ad}</span>
          </label>
        ))}
      </div>
    </Ekran>
  );
}
