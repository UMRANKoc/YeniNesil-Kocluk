import { useRef, useState, type ReactNode } from 'react';
import { Cerceve, Uyari } from '../koc/Cerceve';
import { sayiYaz } from '../ortak/Sonuc';
import { yonelme } from '../ortak/metin';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { kisaTarih } from '../ortak/tarih';
import { DENEME, servis, type ExcelOnizleme, type KocKitapIsi, type KocKitapOgrencisi, type KocKitapVerisi, type RafKitabi, type YeniRafKitabi } from '../servis';
import { Secim } from '../kamp/Pencereler';
import { ayniAd, azalinca, azaltOnerisi, bosSayisi, farklar, kaldigiKitap, konuListesi, konuyaKat, onceSiniri, ondalik, ozet, rafYazisi, testSayisi, type Acik } from './mantik';

type Taslak = Pick<RafKitabi, 'ad' | 'ders' | 'yayin' | 'yil' | 'sinif' | 'program'>;
type OnayYeri = { kisi: string; ad: string };

export type KocAcik =
  | (Acik & { kisi: string })
  | { tur: 'ekle'; onay?: OnayYeri; taslak?: Taslak }
  | { tur: 'onizle'; onay?: OnayYeri; taslak: Taslak; dosya: ExcelOnizleme }
  | { tur: 'elle'; onay?: OnayYeri; taslak: Taslak }
  | { tur: 'belirsiz'; raf: string };

interface P {
  oturum: Oturum;
  v: KocKitapVerisi;
  ac: (a: KocAcik | null) => void;
  yaz: (is: KocKitapIsi, mesaj: string, sonra?: () => void, geriAlinmaz?: boolean) => void;
  mesgul: boolean;
  cevrimdisi: boolean;
  bildirim: ReactNode;
}
type Ogr = P & { o: KocKitapOgrencisi };

export function KocPenceresi({ acik, ...p }: P & { acik: KocAcik }) {
  if (acik.tur === 'ekle') return <Ekle {...p} {...acik} />;
  if (acik.tur === 'onizle') return <Onizle {...p} {...acik} />;
  if (acik.tur === 'elle') return <Elle {...p} {...acik} />;
  if (acik.tur === 'belirsiz') return <Belirsiz key={acik.raf} {...p} raf={acik.raf} />;
  const o = p.v.ogrenciler.find((x) => x.id === acik.kisi);
  if (!o) return null;
  const k = JSON.stringify(acik);
  switch (acik.tur) {
    case 'test': return <Test key={k} {...p} o={o} {...acik} />;
    case 'fark': return <Fark key={k} {...p} o={o} konu={acik.konu} />;
    case 'azalt': return <Azalt key={k} {...p} o={o} />;
    case 'sor': return <Sor key={k} {...p} o={o} konu={acik.konu} />;
    case 'yeni': return <Yeni key={k} {...p} o={o} {...acik} />;
    case 'onay': return <Onay key={k} {...p} o={o} ad={acik.ad} />;
    case 'eski': return <Eski key={k} {...p} o={o} />;
  }
}

const Kapat = ({ ac, ad = 'Vazgeç' }: { ac: P['ac']; ad?: string }) => <Bag className="duz" onClick={() => ac(null)}>{ad}</Bag>;

function Test({ v, o, kitap, konu, no, ac, yaz, mesgul, bildirim }: Ogr & { kitap: string; konu: string; no: number }) {
  const kb = o.kitaplar.find((k) => k.id === kitap);
  const c = kb?.konular.find((x) => x.ad === konu);
  const t = c?.testler.find((x) => x.no === no);
  if (!kb || !c || !t) return null;
  const ad = `${konu}, Test ${no}`;
  const yap = (ne: Extract<KocKitapIsi, { tur: 'test' }>['ne'], mesaj: string, geriAlinmaz?: boolean) => () => yaz({ tur: 'test', kisi: o.id, kitap, konu, no, ne }, mesaj, () => ac(null), geriAlinmaz);
  const durum = {
    cozuldu: `${t.dogru} doğru, ${t.yanlis} yanlış, ${t.durum === 'cozuldu' && bosSayisi(c, t)} boş`,
    bekliyor: 'Çözdü, sonucu henüz girilmedi.',
    yarim: t.kalan ? `Yarım. Kalan ${t.kalan} soru.` : 'Yarım kaldı.',
    once: 'Çözdüğünü söyledi. Sonucu yok, hıza katılmaz.',
    atlandi: 'Atlandı, sonraki test çözüldü.',
    bos: c.gelmedi ? 'Konunun sırası gelmedi.' : 'Henüz çözülmedi.',
  }[t.durum];
  const acikTest = (t.durum === 'bos' || t.durum === 'atlandi') && kb.tur === 'ana';
  return (
    <Cerceve ust={`${o.ad} · ${kb.ad}`} baslik={ad} kapat={() => ac(null)} bildirim={bildirim}>
      <p><strong>{durum}</strong></p>
      {t.tarih && <p>{kisaTarih(t.tarih)} · {t.durum === 'once' ? 'Beyan' : t.kendi ? 'Kendi çözdü' : 'Programdan'}</p>}
      {t.durum === 'atlandi' && <p>{t.neden ? `${o.ad}: ${t.neden}` : `${o.ad} neden seçmedi. Görüşmede sorabilirsin.`}</p>}
      {!t.plan && kb.tur === 'ana' && <p>Bu test planda yok.</p>}
      {t.sirada && <p>Sıraya aldın. Sonraki öneride bu test gelir.</p>}
      {t.durum === 'cozuldu' && (
        <>
          {t.bakildi ? <Dugme bos kapali={mesgul} onClick={yap('kontrolGeri', 'Kontrol geri alındı.')}>Kontrolü geri al</Dugme> : <Dugme kapali={mesgul} onClick={yap('kontrol', `${ad}: kontrol edildi.`)}>Kontrol edildi</Dugme>}
          <p className="soluk">{t.bakildi ? 'Baktın. Öğrenci “Koçun baktı” yazısını görür.' : 'Defterine baktıysan bas. Fotoğraf isteme, izin metni onaylanınca açılacak.'}</p>
        </>
      )}
      {t.durum === 'bekliyor' && (t.hatirlatildi === v.tarih ? <p>Bugün hatırlattın.</p> : <Dugme kapali={mesgul} onClick={yap('hatirlat', `${yonelme(o.ad)} hatırlatma gitti.`, true)}>Sonucu hatırlat</Dugme>)}
      {t.durum === 'yarim' && <p className="soluk">Kalan kısım için karar haftalık program ekranında verilir.</p>}
      {acikTest && !t.sirada && <Dugme kapali={mesgul} onClick={yap('sirada', 'Sıraya alındı. Haftalık programda önerilecek.')}>Sıraya al</Dugme>}
      {acikTest && (t.plan ? <Dugme bos kapali={mesgul} onClick={yap('cikar', 'Plandan çıkarıldı.')}>Plandan çıkar</Dugme> : <Dugme bos kapali={mesgul} onClick={yap('plan', 'Plana alındı.')}>Plana al</Dugme>)}
      <Kapat ac={ac} ad="Kapat" />
    </Cerceve>
  );
}

function Fark({ v, o, konu, ac, yaz, mesgul, bildirim }: Ogr & { konu: string }) {
  const f = farklar(o, v.ayar, v.tarih).find((x) => x.konu === konu);
  if (!f) return null;
  return (
    <Cerceve ust={`${o.ad} · Son 6 hafta`} baslik={`${konu}: testte iyi, denemede zor`} kapat={() => ac(null)} bildirim={bildirim}>
      <p><strong>Testte {f.dogru}/{f.soru}, denemelerde {f.denemeDogru}/{f.denemeSoru} doğru.</strong></p>
      <p>Süre, karışık soru ya da unutma olabilir. Birlikte bir soru çözün.</p>
      <div className="satirlar">
        {f.testler.map((t) => <p key={t.no}><strong>Test {t.no}</strong><small>{t.dogru} doğru, {t.yanlis} yanlış, {bosSayisi(t, t)} boş · {kisaTarih(t.tarih!)}</small></p>)}
      </div>
      <Dugme kapali={mesgul} onClick={() => yaz({ tur: 'farkKapat', kisi: o.id, konu }, 'Kapandı. Yeni denemede fark sürerse yeniden çıkar.', () => ac(null))}>Birlikte baktık</Dugme>
      <p className="soluk">Bunu yalnız sen görürsün. Öğrenciye ve veliye gitmez.</p>
      <Kapat ac={ac} ad="Kapat" />
    </Cerceve>
  );
}

function Azalt({ v, o, ac, yaz, mesgul, bildirim }: Ogr) {
  const x = ozet(o, v.ayar, v.tarih);
  const l = azaltOnerisi(o, v.ayar, x.fazla);
  const [n, setN] = useState<Record<string, number>>(() => Object.fromEntries(l.map((k) => [k.anahtar, k.n])));
  const [uyari, setUyari] = useState('');
  const toplam = Object.values(n).reduce((a, b) => a + b, 0);
  const dokunulan = l.filter((k) => k.eksik && n[k.anahtar]);
  const degis = (k: (typeof l)[number], fark: number) => {
    const yeni = (n[k.anahtar] ?? 0) + fark;
    if (yeni > k.enCok) return setUyari(`${k.konu}: en az ${v.ayar.enAzPlan} test planda kalmalı ya da boş test kalmadı.`);
    setUyari('');
    setN({ ...n, [k.anahtar]: Math.max(0, yeni) });
  };
  const gonder = () => (toplam ? yaz({ tur: 'azalt', kisi: o.id, sayilar: n }, `${toplam} test çıkarıldı. Öğrenci isterse yine çözebilir.`, () => ac(null)) : setUyari('Önce en az 1 test seç.'));
  return (
    <Cerceve ust={o.ad} baslik={toplam ? `${toplam} test çıkarsa haftada ${ondalik(azalinca(x.kalan, toplam, x.hafta))} olur` : 'Hangi konudan çıkaralım?'} kapat={() => ac(null)} gonder={gonder} bildirim={bildirim}>
      <p>{dokunulan.length ? `${dokunulan.map((k) => `${k.konu}: ${n[k.anahtar]} test çıkarıyorsun`).join('. ')}. Son denemede eksik çıkmıştı.` : `Son denemede eksik çıkan konulara dokunmadık: ${o.eksik.join(', ')}.`}</p>
      <div className="satirlar">
        {l.map((k) => (
          <div className="iki-uc" key={k.anahtar}>
            <p><strong>{k.konu}</strong><small>Planda {k.planli - (n[k.anahtar] ?? 0)} test kalır</small></p>
            <div className="sayac dar">
              <button type="button" aria-label={`${k.konu}, daha az çıkar`} onClick={() => degis(k, -1)}>−</button>
              <span role="status">{n[k.anahtar] ?? 0}</span>
              <button type="button" aria-label={`${k.konu}, daha çok çıkar`} onClick={() => degis(k, 1)}>+</button>
            </div>
          </div>
        ))}
      </div>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit" kapali={mesgul}>{toplam ? `${toplam} testi plandan çıkar` : 'Plandan çıkar'}</Dugme>
      <Kapat ac={ac} />
    </Cerceve>
  );
}

function Sor({ o, konu, ac, yaz, mesgul, bildirim }: Ogr & { konu: string }) {
  const [n, setN] = useState<number>();
  const [uyari, setUyari] = useState('');
  const c = kaldigiKitap(o, konu)?.konular.find((x) => x.ad === konu);
  const enCok = c ? onceSiniri(c).enCok : 0;
  const gonder = () => (n === undefined ? setUyari('Önce son çözdüğü testi seç.') : yaz({ tur: 'kaldigi', kisi: o.id, konu, n }, n ? `Kaydedildi. Test ${n} ve öncesi çözülmüş sayıldı.` : 'Kaydedildi. Test 1’den başlayacak.', () => ac(null)));
  return (
    <Cerceve ust={o.ad} baslik={`${konu}: kaçıncı testte kaldı?`} kapat={() => ac(null)} gonder={gonder} bildirim={bildirim}>
      <p>Siteden önce hangi testleri çözdüğünü hatırlamıyor. Görüşmede kitabına birlikte bakın.</p>
      <div className="cok-secim"><Secim ad="Son çözdüğü test" secili={n} sec={(x) => { setN(x); setUyari(''); }} liste={Array.from({ length: enCok + 1 }, (_, i) => ({ deger: i, yazi: i ? `Test ${i}` : 'Hiç çözmemiş' }))} /></div>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit" kapali={mesgul}>Kaydet</Dugme>
      <Kapat ac={ac} ad="Sonra" />
    </Cerceve>
  );
}

function Yeni({ o, kitap, konu, ac, yaz, mesgul, bildirim }: Ogr & { kitap: string; konu?: string }) {
  const kb = o.kitaplar.find((k) => k.id === kitap);
  if (!kb) return null;
  const ana = () => yaz({ tur: 'kitapTuru', kisi: o.id, kitap, yeni: 'ana' }, 'Ana kitap oldu. Aynı konunun eski kitabı plandan çıktı.', () => ac(null));
  return (
    <Cerceve ust={o.ad} baslik={kb.ad} kapat={() => ac(null)} bildirim={bildirim}>
      <p>{konu ? `${konu} için plandaki testler bitti. Yeni kitap gerekmeden bu yedekten devam edebilir.` : `${o.ad} bu kitabın elinde olduğunu söyledi. Şimdilik yedek, plana sayılmıyor.`}</p>
      <p>{kb.konular.map((c) => `${c.ad}, ${c.testler.length} test`).join(' · ')}</p>
      {!konu && <Dugme kapali={mesgul} onClick={() => yaz({ tur: 'yedekKalsin', kisi: o.id, kitap }, 'Yedek kaldı. Çözerse yine kaydedilir.', () => ac(null))}>Yedek kalsın</Dugme>}
      <Dugme bos={!konu} kapali={mesgul} onClick={ana}>Ana kitap yap</Dugme>
      <Kapat ac={ac} ad="Sonra" />
    </Cerceve>
  );
}

function Onay({ v, o, ad, ac, yaz, mesgul, bildirim }: Ogr & { ad: string }) {
  const x = o.onay.find((y) => y.ad === ad);
  if (!x) return null;
  const benzer = v.raf.find((r) => ayniAd(r.ad, ad));
  const kitap = { ad, ders: '', yayin: '', yil: '', sinif: o.sinif.startsWith('7') ? '7. sınıf' : '8. sınıf', program: o.sinif.startsWith('7') ? ('maarif' as const) : ('2018' as const) };
  // Elinde aynı konudan ne kadar boş test var? Yeni kitap gerekmeyebilir.
  const konular = [...new Set(x.testler.map((t) => t.konu))].map((konu) => {
    const c = o.kitaplar.filter((k) => k.tur === 'ana').flatMap((k) => k.konular).filter((c) => ayniAd(c.ad, konu));
    return { ad: c[0]?.ad ?? konu, bos: c.flatMap((k) => k.testler).filter((t) => t.durum === 'bos').length };
  }).filter((k) => k.bos);
  const kapat = () => ac(null);
  return (
    <Cerceve ust={`Onay bekleyen kitap · ${o.ad}`} baslik={ad} kapat={kapat} bildirim={bildirim}>
      <p>{o.ad} bu kitabın elinde olduğunu söyledi. Eklersen yedek olur, plana sayılmaz.</p>
      {konular.map((k) => <p key={k.ad}>{k.ad} için elinde {k.bos} boş test var.</p>)}
      {x.testler.length > 0 && <p>Bu arada yazdıkları onaylayınca işlenecek: {x.testler.map((t) => `${t.konu}, Test ${t.no} · ${t.dogru} doğru, ${t.yanlis} yanlış`).join('; ')}.</p>}
      {benzer && (
        <>
          <p className="uyari">Bu kitap kütüphanede olabilir: {benzer.ad}, {benzer.yil}.</p>
          <Dugme kapali={mesgul} onClick={() => yaz({ tur: 'onay', kisi: o.id, ad, raf: benzer.id }, `${o.ad} bu kitabı kitaplığında görecek.`, kapat)}>Aynı kitap</Dugme>
        </>
      )}
      <Dugme bos={!!benzer} onClick={() => ac({ tur: 'ekle', onay: { kisi: o.id, ad }, taslak: kitap })}>Yeni kitap, testlerini ekle</Dugme>
      <Dugme bos kapali={mesgul} onClick={() => yaz({ tur: 'onay', kisi: o.id, ad }, `${o.ad} şunu görecek: Koçun bu kitabı seninle konuşacak.`, kapat)}>Ekleme, öğrenciyle konuş</Dugme>
      <Kapat ac={ac} ad="Sonra" />
    </Cerceve>
  );
}

const UYUM = { ayni: 'Yeni programda aynı', kismen: 'Yeni programda kısmen var', kalkti: 'Yeni programdan kalktı' };

function Eski({ o, ac, yaz, mesgul, bildirim }: Ogr) {
  const e = o.eskiKitap;
  const [secilen, setSecilen] = useState(() => e?.konular.filter((k) => k.uyum === 'ayni').map((k) => k.ad) ?? []);
  if (!e) return null;
  const sayi = e.konular.filter((k) => secilen.includes(k.ad)).reduce((a, k) => a + k.sayi, 0);
  return (
    <Cerceve ust={`${o.ad} · ${o.sinif} · ${e.sinav}`} baslik="Bu kitap eski programa göre" kapat={() => ac(null)} bildirim={bildirim}>
      <p>{e.ad}, {e.yil}. İşine yarayan konuları seç. {o.ad} seçtiklerini görecek.</p>
      <div className="satirlar">
        {e.konular.map((k) => (
          <label className="isaretli" key={k.ad}>
            <input type="checkbox" checked={secilen.includes(k.ad)} disabled={k.uyum === 'kalkti'} onChange={(x) => setSecilen(x.target.checked ? [...secilen, k.ad] : secilen.filter((y) => y !== k.ad))} />
            <span><strong>{k.ad}, {k.sayi} test</strong><small>{UYUM[k.uyum]}</small></span>
          </label>
        ))}
      </div>
      <Dugme kapali={mesgul} onClick={() => yaz({ tur: 'eskiKitap', kisi: o.id, konular: secilen }, sayi ? `${o.ad} ${sayi} testi görecek.` : `${o.ad} şunu görecek: Koçun bu kitabı seninle konuşacak.`, () => ac(null))}>{sayi ? `${sayi} testi kaydet` : 'Hiçbiri uygun değil'}</Dugme>
      <Kapat ac={ac} ad="Sonra" />
    </Cerceve>
  );
}

/** Adlar sunucudaki ders adlarıyla aynıdır, yoksa kitap eklenmez. */
const DERSLER = ['Matematik', DENEME ? 'Fen' : 'Fen Bilimleri', 'Türkçe', 'İnkılap Tarihi', 'Din Kültürü', 'İngilizce'];
const Grup = ({ ad, children }: { ad: string; children: ReactNode }) => <div className="grup"><p aria-hidden="true"><strong>{ad}</strong></p>{children}</div>;

function Ekle({ oturum, v, onay, taslak, ac, cevrimdisi, bildirim }: P & { onay?: OnayYeri; taslak?: Taslak }) {
  const [t, setT] = useState<Taslak>(taslak ?? { ad: '', ders: '', yayin: '', yil: '', sinif: '', program: '2018' });
  const is = useIslem();
  const secici = useRef<HTMLInputElement>(null);
  const yaz = (x: Partial<Taslak>) => { setT({ ...t, ...x }); is.temizle(); };
  const temiz = { ...t, ad: t.ad.trim(), yayin: t.yayin.trim() };
  const eksik = () =>
    !temiz.ad ? 'Kitabın adını yaz.'
    : !t.ders ? 'Dersi seç.'
    : !t.sinif ? 'Sınıfı seç.'
    : !/^20\d\d$/.test(t.yil) ? 'Basım yılını 4 rakamla yaz.'
    : v.raf.some((r) => ayniAd(r.ad, temiz.ad) && r.yil === t.yil) ? 'Bu kitap kütüphanede var.'
    : cevrimdisi ? 'İnternet yok. Bağlanınca yapabilirsin.'
    : '';
  const ilerle = (f: () => void) => () => {
    const e = eksik();
    if (e) is.uyar(e);
    else f();
  };
  const dosyaGeldi = (dosya?: File) =>
    dosya && void is.calistir(() => servis.excelOku(oturum, dosya, t), (d) => (d ? ac({ tur: 'onizle', onay, taslak: temiz, dosya: d }) : is.uyar('Dosyayı okuyamadık. Örnek dosyadaki gibi üç sütun olmalı: konu, test, soru sayısı.')));
  return (
    <Cerceve ust={onay ? `${v.ogrenciler.find((o) => o.id === onay.kisi)?.ad} bekliyor` : 'Kütüphane'} baslik="Kitap ekle" kapat={() => ac(null)} bildirim={bildirim}>
      <label className="yazi">Kitabın adı<input type="text" autoComplete="off" maxLength={60} value={t.ad} onChange={(e) => yaz({ ad: e.target.value })} /></label>
      <div className="yan-yana">
        <label className="yazi">Yayınevi<input type="text" autoComplete="off" maxLength={40} value={t.yayin} onChange={(e) => yaz({ yayin: e.target.value })} /></label>
        <label className="yazi">Basım yılı<input type="text" inputMode="numeric" autoComplete="off" value={t.yil} onChange={(e) => yaz({ yil: sayiYaz(e.target.value, 4) })} /></label>
      </div>
      <Grup ad="Ders"><div className="cok-secim"><Secim ad="Ders" secili={t.ders} sec={(ders) => yaz({ ders })} liste={DERSLER.map((d) => ({ deger: d, yazi: d }))} /></div></Grup>
      <Grup ad="Sınıf"><div className="cok-secim"><Secim ad="Sınıf" secili={t.sinif} sec={(sinif) => yaz({ sinif, program: sinif[0] === '7' ? 'maarif' : '2018' })} liste={['7. sınıf', '8. sınıf'].map((d) => ({ deger: d, yazi: d }))} /></div></Grup>
      <Grup ad="Program"><div className="cok-secim"><Secim ad="Program" secili={t.program} sec={(program) => yaz({ program: program as Taslak['program'] })} liste={[{ deger: '2018', yazi: '2018 programı' }, { deger: 'maarif', yazi: 'Maarif Modeli' }]} /></div></Grup>
      {t.sinif === '7. sınıf' && t.program === '2018' && <p>7. sınıf Maarif Modeli’nde. Kitap eklenir, eski programa göre uyarısıyla görünür.</p>}
      <Uyari>{is.uyari?.metin ?? ''}</Uyari>
      <input ref={secici} type="file" hidden accept=".xlsx,.csv" onChange={(e) => { dosyaGeldi(e.target.files?.[0]); e.target.value = ''; }} />
      <Dugme kapali={is.mesgul} onClick={ilerle(() => secici.current?.click())}>{is.mesgul ? 'Dosya okunuyor…' : 'Excel seç'}</Dugme>
      <Dugme bos onClick={ilerle(() => ac({ tur: 'elle', onay, taslak: temiz }))}>Elle gir</Dugme>
      <p className="soluk">Yalnız test adı, konu ve soru sayısı. Kitap sayfası ya da soru yükleme. <a download="ornek-kitap.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent('\ufeffKonu;Test;Soru sayısı\nÜslü İfadeler;Test 1;12\nÜslü İfadeler;Test 2;12\n')}>Örnek dosyayı indir</a></p>
      <Kapat ac={ac} />
    </Cerceve>
  );
}

/** Kitabı rafa koyar, bekleyen öğrenciye yedek olarak ekler. */
function rafaEkle({ v, yaz, ac }: Pick<P, 'v' | 'yaz' | 'ac'>, kitap: YeniRafKitabi, onay: OnayYeri | undefined, mesaj: string) {
  const kisi = onay && v.ogrenciler.find((o) => o.id === onay.kisi)?.ad;
  yaz({ tur: 'rafaEkle', kitap, onay }, mesaj + (kisi ? ` ${kisi} bu kitabı yedek olarak görecek.` : ''), () => ac(null));
}

function Konular({ belirsiz, secilen, sec }: { belirsiz: RafKitabi['belirsiz']; secilen: Record<string, string>; sec: (ad: string, konu: string) => void }) {
  return belirsiz.map((b) => <Grup key={b.ad} ad={`${b.ad} hangi konu?`}><div className="cok-secim"><Secim ad={`${b.ad} hangi konu?`} secili={secilen[b.ad]} sec={(k) => sec(b.ad, k)} liste={b.secenekler.map((k) => ({ deger: k, yazi: k }))} /></div></Grup>);
}
const liste = (s: Record<string, string>) => Object.entries(s).map(([ad, konu]) => ({ ad, konu }));

function Onizle({ taslak, dosya, onay, ...p }: P & { taslak: Taslak; dosya: ExcelOnizleme; onay?: OnayYeri }) {
  const [secilen, setSecilen] = useState<Record<string, string>>({});
  const [bak, setBak] = useState(false);
  const son = konuyaKat(dosya.konular, dosya.belirsiz, liste(secilen));
  const n = testSayisi(son);
  const kalan = son.belirsiz.length;
  const ekle = () => rafaEkle(p, { ...taslak, ...son }, onay, `${n} test eklendi.${kalan ? ` Kalan ${kalan} test kütüphanede seni bekliyor.` : ''}`);
  return (
    <Cerceve ust={`${taslak.ad} · ${taslak.yil}`} baslik={kalan ? `${n} test hazır, ${kalan} testin konusu belirsiz` : `${n} test hazır`} kapat={() => p.ac(null)} bildirim={p.bildirim}>
      {dosya.tekrar > 0 && <p>{dosya.tekrar} test dosyada iki kez geçiyordu, bir kez aldık.</p>}
      {dosya.siraDisi.map((x) => <p key={x.ad}>“{x.ad}” testinde {x.soru} soru yazıyordu. Onu ayırdık, dosyada düzeltip yeniden yükleyebilirsin.</p>)}
      <div className="satirlar">{son.konular.map((k) => <p key={k.ad}><strong>{k.ad}</strong><small>{rafYazisi(k)}</small></p>)}</div>
      {bak && <Konular belirsiz={dosya.belirsiz} secilen={secilen} sec={(ad, konu) => setSecilen({ ...secilen, [ad]: konu })} />}
      {kalan > 0 && !bak && <Dugme onClick={() => setBak(true)}>{kalan} teste bak</Dugme>}
      <Dugme bos={kalan > 0 && !bak} kapali={p.mesgul} onClick={ekle}>{n} testi ekle</Dugme>
      <p className="soluk">{DENEME && 'Deneme sürümünde dosyan okunmaz, örnek testler gelir. '}Konusu belli olmayan test ödev verilemez.</p>
      <Bag className="duz" onClick={() => p.ac({ tur: 'ekle', onay, taslak })}>Geri</Bag>
    </Cerceve>
  );
}

function Elle({ taslak, onay, ...p }: P & { taslak: Taslak; onay?: OnayYeri }) {
  const [satirlar, setSatirlar] = useState<RafKitabi['konular']>([]);
  const [konu, setKonu] = useState('');
  const [sayi, setSayi] = useState('');
  const [soru, setSoru] = useState('');
  const [uyari, setUyari] = useState('');
  const n = testSayisi({ konular: satirlar });
  function konuEkle() {
    if (!konu || !Number(sayi) || !Number(soru)) return setUyari('Konuyu seç, test ve soru sayısını yaz.');
    if (satirlar.some((x) => x.ad === konu)) return setUyari('Bu konu listede var. Değiştirmek için önce sil.');
    if (Number(sayi) > 60 || Number(soru) > 60) return setUyari('Sayı yüksek görünüyor. En çok 60 olabilir.');
    setSatirlar([...satirlar, { ad: konu, sayi: Number(sayi), soru: Number(soru) }]);
    setKonu('');
    setSayi('');
    setUyari('');
  }
  const bitir = () => (konu || sayi ? setUyari('Son konu eklenmedi. “Konuyu ekle”ye bas.') : rafaEkle(p, { ...taslak, konular: satirlar, belirsiz: [] }, onay, `${n} test eklendi.`));
  return (
    <Cerceve ust={`${taslak.ad} · ${taslak.yil}`} baslik="Testleri elle gir" kapat={() => p.ac(null)} gonder={konuEkle} bildirim={p.bildirim}>
      {satirlar.length > 0 && (
        <div className="satirlar">
          {satirlar.map((x) => (
            <div className="iki-uc" key={x.ad}>
              <p><strong>{x.ad}</strong><small>{rafYazisi(x)}</small></p>
              <Bag className="kucuk sil" aria-label={`${x.ad}, sil`} onClick={() => setSatirlar(satirlar.filter((y) => y !== x))}>Sil</Bag>
            </div>
          ))}
        </div>
      )}
      <Grup ad="Konu"><div className="cok-secim"><Secim ad="Konu" secili={konu} sec={(k) => { setKonu(k); setUyari(''); }} liste={konuListesi(p.v.konular, taslak).map((k) => ({ deger: k, yazi: k }))} /></div></Grup>
      <div className="yan-yana">
        <label className="yazi">Kaç test?<input type="text" inputMode="numeric" autoComplete="off" value={sayi} onChange={(e) => { setSayi(sayiYaz(e.target.value)); setUyari(''); }} /></label>
        <label className="yazi">Testte kaç soru?<input type="text" inputMode="numeric" autoComplete="off" value={soru} onChange={(e) => { setSoru(sayiYaz(e.target.value)); setUyari(''); }} /></label>
      </div>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit" bos={n > 0}>Konuyu ekle</Dugme>
      {n > 0 && <Dugme kapali={p.mesgul} onClick={bitir}>{n} testle kitabı ekle</Dugme>}
      <Bag className="duz" onClick={() => p.ac({ tur: 'ekle', onay, taslak })}>Geri</Bag>
    </Cerceve>
  );
}

function Belirsiz({ v, raf, ac, yaz, mesgul, bildirim }: P & { raf: string }) {
  const r = v.raf.find((x) => x.id === raf);
  const [secilen, setSecilen] = useState<Record<string, string>>({});
  const [uyari, setUyari] = useState('');
  if (!r?.belirsiz.length) return null;
  const n = Object.keys(secilen).length;
  return (
    <Cerceve ust={r.ad} baslik={`${r.belirsiz.length} testin konusu eksik`} kapat={() => ac(null)} gonder={() => (n ? yaz({ tur: 'konusuBelli', raf, secilen: liste(secilen) }, `${n} test eklendi.`, () => ac(null)) : setUyari('Önce en az 1 testin konusunu seç.'))} bildirim={bildirim}>
      <p>Konusunu seçmeden bu testler ödev verilemez.</p>
      <Konular belirsiz={r.belirsiz} secilen={secilen} sec={(ad, konu) => { setSecilen({ ...secilen, [ad]: konu }); setUyari(''); }} />
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit" kapali={mesgul}>{n ? `${n} testi ekle` : 'Testleri ekle'}</Dugme>
      <Kapat ac={ac} ad="Sonra" />
    </Cerceve>
  );
}
