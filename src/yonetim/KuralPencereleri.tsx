import { useState } from 'react';
import { kucuk } from '../ortak/metin';
import { Bag, Dugme } from '../ortak/parcalar';
import { gunEkle, gunFarki } from '../ortak/tarih';
import { AYAR, farklar, gunYaz, plandakiler, sayilar } from './mantik';
import { adres, Bilgiler, Cipler, kisaAdres, Kopyala, PanelPenceresi, Yazi, type PencereProps } from './Parcalar';
import type { KuralSayilari, SinavKurali, Unite, YonetimVerisi } from './tipler';

export function UnitePenceresi({ u, ...x }: PencereProps & { u: Unite }) {
  const { v, p } = x;
  const [kim, setKim] = useState('');
  const [dis, setDis] = useState(false);
  const g = (t: string) => gunYaz(t, v.tarih);
  const brans = v.hesaplar.filter((h) => h.brans && kucuk(h.brans) === kucuk(u.ders) && !h.kapali && !h.davet);
  const plan = plandakiler(v, u);
  const ayri = u.konular.filter((k) => k.ayri);
  const ders = kucuk(u.ders);
  const dip = u.onay
    ? plan.length ? `Şu an ${plan.length} öğrencinin planında: ${plan.map((h) => h.ad).join(', ')}. Kaldırırsan “Bu konu şimdilik kapalı, çözdüklerin duruyor” yazısını görürler, koçlarına “Yerine konu seç” işi düşer.` : 'Şu an kimsenin planında değil.'
    : u.gonder ? 'Öğretmen konuları onaylayınca kendiliğinden yayınlanır.' : 'Öğretmen yalnız bu konuları görür, öğrenci bilgisi görmez.';
  return (
    <PanelPenceresi {...x} ust={`${u.ders} · ${u.grup}`} baslik={u.ad} kapatAdi="Kapat" dip={dip}>
      <Bilgiler satirlar={[
        ['Durum', u.onay ? 'Yayında' : u.gonder ? 'Yanıt bekleniyor' : 'Öğrenciye kapalı'], ['Kaynak', u.kaynak],
        ['Onaylayan', u.onay ? `${u.onay.kim}, ${g(u.onay.gun)}` : u.gonder ? undefined : 'Yok'], u.gonder && ['Gönderilen', `${u.gonder.kim}, ${g(u.gonder.gun)}`], u.gonder && ['Bağlantı', kisaAdres('ogretmen/' + u.gonder.link)],
      ]} />
      {u.esleme && u.onay ? (
        <>
          <p>Eski programa göre:</p>
          <Bilgiler satirlar={[...u.konular.filter((k) => !k.ayri).map((k) => [k.ad, k.fark + (k.not ? `: ${k.not}` : '')] as const), u.kalkan?.sonuc && [u.kalkan.ad, u.kalkan.sonuc]]} />
          {u.konular.some((k) => k.fark === 'Kısmen') && <p>“Kısmen” olan konu bitmiş sayılmaz, öğrenci yeniden bakar.</p>}
        </>
      ) : <p>{u.konular.filter((k) => !k.ayri).map((k) => k.ad).join(' · ')}</p>}
      {ayri.map((k) => <p className="uyari" key={k.ad}>{k.ad} öğrenciye kapalı. Öğretmen ayırdı, neden: {k.ayri}.{k.yeniden && ' Yeniden gönderildi.'}</p>)}
      {u.gonder ? (
        <>
          <Kopyala metin={adres('ogretmen/' + u.gonder.link)} ad="Bağlantıyı kopyala" tamam="Kopyalandı." bildir={x.bildir} />
          {!u.onay && <Dugme bos kapali={p.mesgul} onClick={() => p.islet({ tur: 'uniteVazgec', id: u.id })}>Başka öğretmen seç</Dugme>}
        </>
      ) : u.onay ? (
        ayri.length > 0 && <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'konuYeniden', id: u.id })}>Düzelttim, yeniden gönder</Dugme>
      ) : (
        <>
          <Cipler ad="Kim onaylasın?" liste={[...brans.map((h) => [h.ad, h.ad] as const), ['', `Dışarıdan bir ${ders} öğretmeni`] as const]} deger={dis ? '' : kim || undefined} sec={(k) => { setKim(k); setDis(!k); p.setUyari(''); }} />
          {!brans.length && <p>Hesaplarda {ders} öğretmeni yok.</p>}
          {dis && <Yazi ad="Öğretmenin adı" deger={kim} yaz={setKim} />}
          <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'uniteGonder', id: u.id, kim })}>Onay bağlantısı hazırla</Dugme>
        </>
      )}
      {u.onay && <Dugme bos className="tehlike" kapali={p.mesgul} onClick={() => p.islet({ tur: 'uniteKaldir', id: u.id }, x.kapat)}>Yayından kaldır</Dugme>}
    </PanelPenceresi>
  );
}

export const KURAL_DURUMU = { kesin: 'Kesin', gecici: 'Geçici kural', taslak: 'Taslak' };
const oncekiYil = (k: SinavKurali) => Number(k.ad.slice(-4)) - 1;

export function KuralPenceresi({ k, ...x }: PencereProps & { k: SinavKurali }) {
  const s = k.surumler.at(-1)!;
  const ac = (surum?: number) => x.ac({ tur: 'sayilar', id: k.id, surum });
  return (
    <PanelPenceresi {...x} ust={KURAL_DURUMU[k.durum] + (s.no ? ` · ${s.no}. sürüm` : '')} baslik={k.ad} kapatAdi="Kapat" dip={s.deneme ? `Bu kuralla hesaplanmış ${s.deneme} deneme var.` : 'Bu kuralla hesaplanmış deneme yok.'}>
      {k.durum === 'gecici' && <p className="uyari">Kılavuz bekleniyor. Denemeler {oncekiYil(k)} kuralıyla hesaplanıyor.</p>}
      {k.durum === 'taslak' && <p className="uyari">Kural açıklanmadı. Bu şablonla net hesaplanmaz.</p>}
      <Bilgiler satirlar={[...s.sure.map((y) => [y.ad, `${y.dakika} dakika`] as const), ['Yanlış kuralı', `${s.oran} yanlış 1 doğruyu götürür`], ['Kaynak', k.kaynak ?? 'Kılavuz bekleniyor']]} />
      <Bilgiler satirlar={s.dersler.map((d) => [d.ad, `${d.soru} soru${d.katsayi ? `, katsayı ${d.katsayi}` : ''}`] as const)} />
      {k.agirliksiz && <p>Netler hesaplanır. Puan ağırlıkları kılavuzla ayrıca girilecek, o zamana kadar puan gösterilmez.</p>}
      <Dugme bos={k.durum === 'kesin'} onClick={() => ac()}>{k.durum === 'kesin' ? 'Yeni sürüm aç' : 'Kılavuz çıktı, karşılaştır'}</Dugme>
      <div className="islem-baglari">
        {k.surumler.filter((y) => y.deneme).map((y) => <Bag key={y.no} onClick={() => ac(y.no)}>{y === s ? 'Giriş hatasını düzelt' : `${y.no}. sürüm, ${y.deneme} deneme: giriş hatasını düzelt`}</Bag>)}
      </div>
    </PanelPenceresi>
  );
}

const ornekNet = (oran: number) => (60 - 15 / oran).toFixed(2).replace('.', ',');

/** surum verilirse o sürümün giriş hatası düzeltilir, verilmezse kılavuzla karşılaştırılır. */
export function SayilarPenceresi({ k, surum, ...x }: PencereProps & { k: SinavKurali; surum?: number }) {
  const { p } = x;
  const hata = surum !== undefined;
  const s = k.surumler.find((y) => y.no === surum) ?? k.surumler.at(-1)!;
  const [y, setY] = useState<KuralSayilari>(() => sayilar(s));
  const [kaynak, setKaynak] = useState('');
  const [neden, setNeden] = useState('');
  const f = farklar(s, y);
  const oranDegisti = y.oran !== s.oran;
  const degis = (l: (number | undefined)[], i: number, m: string) => l.map((n, j) => (j === i ? Number(m) : n));
  const alan = (ad: string, deger: number | undefined, eski: number, yaz: (m: string) => void) => <Yazi key={ad} ad={ad} rakam={3} fark={deger !== eski} deger={deger ? String(deger) : ''} yaz={(m) => { yaz(m); p.setUyari(''); }} />;
  const dugme = hata ? (oranDegisti ? `${s.deneme} denemenin netini düzelt` : 'Düzelt') : f.length || k.durum === 'kesin' ? 'Yeni sürüm aç' : k.agirliksiz ? 'Aynı, net kuralını kesinleştir' : 'Aynı, kuralı kesinleştir';
  return (
    <PanelPenceresi {...x} ust={k.ad + (hata ? ` · ${s.no}. sürüm` : '')} baslik={hata ? 'Giriş hatasını düzelt' : 'Kılavuzdaki sayılarla karşılaştır'} dip={!hata && s.deneme > 0 && `Sayı değişirse eski ${s.deneme} deneme kendi kuralıyla kalır.`}>
      <p>{hata ? 'Yalnız sayı yanlış girildiyse kullan. Kural değiştiyse yeni sürüm aç.' : 'Yalnız farklı olanı değiştir.'}</p>
      <div className="ikiser">
        {s.sure.map((d, i) => alan(`${d.ad}, dakika`, y.sure[i], d.dakika, (m) => setY({ ...y, sure: degis(y.sure, i, m) as number[] })))}
        {s.dersler.map((d, i) => (
          <div key={d.ad} className="ikiser">
            {alan(`${d.ad}, soru`, y.soru[i], d.soru, (m) => setY({ ...y, soru: degis(y.soru, i, m) as number[] }))}
            {d.katsayi && alan(`${d.ad}, katsayı`, y.katsayi[i], d.katsayi, (m) => setY({ ...y, katsayi: degis(y.katsayi, i, m) }))}
          </div>
        ))}
      </div>
      {alan('Kaç yanlış 1 doğruyu götürür?', y.oran, s.oran, (m) => setY({ ...y, oran: Number(m) }))}
      {f.length > 0 && <Bilgiler satirlar={f.map(([ad, a, b]) => [ad, `${a} → ${b || 'boş'}`] as const)} />}
      {hata ? (
        <>
          {f.length > 0 && !oranDegisti && <p>Netler değişmez, yalnız kural bilgisi düzelir.</p>}
          {oranDegisti && y.oran > 0 && <p>Örnek: 60 doğru, 15 yanlış. Net {ornekNet(s.oran)} yerine {ornekNet(y.oran)} olur. Öğrenci eski ve yeni neti yan yana görür.</p>}
          <Cipler ad="Neden?" liste={['Yanlış yazılmış', 'Kaynak yanlış okunmuş'].map((n) => [n, n] as const)} deger={neden} sec={setNeden} />
        </>
      ) : <Yazi ad="Kılavuzun adı ya da bağlantısı" deger={kaynak} yaz={(m) => { setKaynak(m); p.setUyari(''); }} />}
      <Dugme kapali={p.mesgul} onClick={() => p.islet(hata ? { tur: 'kuralDuzelt', id: k.id, surum, sayilar: y, neden } : { tur: 'kuralKesinlestir', id: k.id, sayilar: y, kaynak }, x.kapat)}>{dugme}</Dugme>
    </PanelPenceresi>
  );
}

export function CopPenceresi({ c, ...x }: PencereProps & { c: YonetimVerisi['cop'][number] }) {
  const { v, p } = x;
  const { id, ad: adi } = c.paket;
  const [sil, setSil] = useState(false);
  const [ad, setAd] = useState('');
  return (
    <PanelPenceresi {...x} ust={`Paket · ${AYAR.copGun - gunFarki(c.gun, v.tarih)} gün kaldı`} baslik={adi} kapatAdi={sil ? 'Vazgeç' : 'Kapat'}>
      <p>{gunYaz(gunEkle(c.gun, AYAR.copGun), v.tarih)} günü kendiliğinden silinir.</p>
      {sil ? (
        <>
          <Yazi ad={`Geri alınamaz. Adını yaz: ${adi}`} deger={ad} yaz={(m) => { setAd(m); p.setUyari(''); }} />
          <Dugme bos className="tehlike" kapali={p.mesgul} onClick={() => p.islet({ tur: 'copSil', id, ad }, x.kapat)}>Kalıcı sil</Dugme>
        </>
      ) : (
        <>
          <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'copGeri', id }, x.kapat)}>Taslak olarak geri al</Dugme>
          <div className="islem-baglari"><Bag className="tehlike" onClick={() => setSil(true)}>Kalıcı sil</Bag></div>
        </>
      )}
    </PanelPenceresi>
  );
}
