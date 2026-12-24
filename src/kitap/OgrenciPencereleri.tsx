import { useState } from 'react';
import { Bag, Dugme } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { SayiAlani, sayiYaz, SonucAlanlari, sonucHesapla, type Yazilan } from '../ortak/Sonuc';
import type { KitapIsi, KitaplarBilgisi, TestSonucu, YazilanTest } from '../servis';
import { ayniAd, bekleyenler, bosSayisi, onceSiniri, programda, sade, testSorusu, type TestYeri } from './mantik';

export type OgrenciAcik =
  /** sirali: bekleyen sonuçlar art arda sorulur. atla: "Sonra gireceğim" denenler. */
  | { tur: 'sonuc'; yer: TestYeri; sirali?: boolean; atla?: string[] }
  | { tur: 'once'; kitap: string; konu: string }
  | { tur: 'ekle' }
  | { tur: 'yaz'; ad: string; eski?: YazilanTest };

interface P {
  v: KitaplarBilgisi;
  ac: (a: OgrenciAcik | null) => void;
  kaydet: (is: KitapIsi, mesaj: string, geri?: KitapIsi) => void;
  bildir: (m: string) => void;
}
type Tur<T extends OgrenciAcik['tur']> = P & { acik: Extract<OgrenciAcik, { tur: T }> };

export function OgrenciPenceresi({ acik, ...p }: P & { acik: OgrenciAcik }) {
  if (acik.tur === 'sonuc') return <Sonuc key={yerAnahtari(acik.yer)} {...p} acik={acik} />;
  if (acik.tur === 'once') return <Once {...p} acik={acik} />;
  if (acik.tur === 'yaz') return <Yaz {...p} acik={acik} />;
  return <Ekle {...p} />;
}

const yerAnahtari = (y: TestYeri) => `${y.kitap}|${y.konu}|${y.no}`;
const Secenek = ({ ad, sec }: { ad: string; sec: () => void }) => <Dugme className="secenek" onClick={sec}>{ad}</Dugme>;
const Vazgec = ({ ac, ad = 'Vazgeç' }: { ac: P['ac']; ad?: string }) => <Bag className="duz" onClick={() => ac(null)}>{ad}</Bag>;

function Sonuc({ v, acik, ac, kaydet }: Tur<'sonuc'>) {
  const { yer, sirali, atla = [] } = acik;
  const kitap = v.kitaplar.find((k) => k.id === yer.kitap)!;
  const konu = kitap.konular.find((c) => c.ad === yer.konu)!;
  const t = konu.testler.find((x) => x.no === yer.no)!;
  const [deger, setDeger] = useState<Yazilan>(() => (t.durum === 'cozuldu' ? { dogru: String(t.dogru), yanlis: String(t.yanlis) } : { dogru: '', yanlis: '' }));
  const [uyari, setUyari] = useState('');
  const bekleyen = bekleyenler(v.kitaplar);
  const soru = testSorusu(konu, t);
  const baslik = `${yer.konu}, Test ${yer.no} · ${soru} soru`;
  const kapat = () => ac(null);

  if (t.bakildi)
    return (
      <Pencere ust={kitap.ad} baslik={baslik} kapat={kapat}>
        <p>{t.dogru} doğru, {t.yanlis} yanlış, {bosSayisi(konu, t)} boş. Koçun baktı. Yanlış yazdıysan koçuna söyle.</p>
        <Vazgec ac={ac} ad="Kapat" />
      </Pencere>
    );

  const sonraki = (atlananlar: string[]) => {
    const n = sirali && bekleyen.find((b) => yerAnahtari(b) !== yerAnahtari(yer) && !atlananlar.includes(yerAnahtari(b)));
    ac(n ? { tur: 'sonuc', yer: n, sirali, atla: atlananlar } : null);
  };
  // Programdaki işaretlenmemiş testse o günün görevi de biter.
  const programi = kitap.tur === 'ana' && programda(v.program, yer.konu, yer.no) && (t.durum === 'bos' || t.durum === 'atlandi');
  const bitti = programi ? 'Kaydedildi. Programındaki görev de tamamlandı.' : 'Kaydedildi.';
  const yaz = (sonuc: TestSonucu, mesaj: string) => {
    kaydet({ tur: 'test', ...{ kitap: yer.kitap, konu: yer.konu, no: yer.no }, tarih: v.tarih, sonuc }, mesaj, { tur: 'geri', kitap: yer.kitap, konu });
    sonraki(atla);
  };
  function gonder() {
    const { sonuc, hata } = sonucHesapla(soru, deger);
    if (!sonuc) return setUyari(hata);
    yaz({ durum: 'cozuldu', dogru: sonuc.dogru, yanlis: sonuc.yanlis }, bitti);
  }
  return (
    <Pencere ust={kitap.ad + (sirali && bekleyen.length > 1 ? ` · ${bekleyen.length} sonuç bekliyor` : '')} baslik={baslik} kapat={kapat} gonder={gonder}>
      {t.durum === 'yarim' && <p>{t.kalan ? `Kalan ${t.kalan} soruyu` : 'Kalanını'} bitirince testin tamamını yaz.</p>}
      <SonucAlanlari soru={soru} deger={deger} yaz={(d) => { setDeger(d); setUyari(''); }} uyari={uyari} />
      <Dugme type="submit">Kaydet</Dugme>
      {t.durum === 'bekliyor' && <Secenek ad="Sonra gireceğim" sec={() => sonraki([...atla, yerAnahtari(yer)])} />}
      {['bos', 'atlandi', 'yarim'].includes(t.durum) && <Secenek ad="Çözdüm, sonucu sonra gireceğim" sec={() => yaz({ durum: 'bekliyor' }, bitti + ' Sonucu bekliyor.')} />}
      {(t.durum === 'bekliyor' || t.durum === 'atlandi') && <Secenek ad={t.durum === 'atlandi' ? 'Çözdüm, sonucu hatırlamıyorum' : 'Sonucu hatırlamıyorum'} sec={() => yaz({ durum: 'hatirlamiyor' }, bitti + ' Sonuç yazman gerekmiyor.')} />}
      {['once', 'cozuldu', 'bekliyor'].includes(t.durum) && <Secenek ad={t.durum === 'once' ? 'Bunu çözmedim' : 'Bu testi çözmedim'} sec={() => yaz({ durum: 'cozmedi' }, 'Düzeltildi.')} />}
      <Vazgec ac={ac} />
    </Pencere>
  );
}

function Once({ v, acik, ac, kaydet }: Tur<'once'>) {
  const konu = v.kitaplar.find((k) => k.id === acik.kitap)!.konular.find((c) => c.ad === acik.konu)!;
  const { ilk, enCok, simdi } = onceSiniri(konu);
  const [n, setN] = useState(simdi);
  const [uyari, setUyari] = useState('');
  const degis = (y: number) => {
    if (y > enCok) return setUyari(ilk ? `Test ${ilk} zaten kayıtlı.` : `Bu konuda ${enCok} test var.`);
    setUyari('');
    setN(Math.max(0, y));
  };
  const bitir = () => {
    if (n !== simdi) kaydet({ tur: 'once', kitap: acik.kitap, konu: konu.ad, n }, 'Kaydedildi.', { tur: 'geri', kitap: acik.kitap, konu });
    ac(null);
  };
  return (
    <Pencere baslik={`${konu.ad}: kaçıncı teste kadar çözdün?`} kapat={() => ac(null)} gonder={bitir}>
      <p>Siteye başlamadan önce çözdüklerin. Sonuç yazman gerekmez.</p>
      <div className="sayac once-sayaci">
        <button type="button" aria-label="Bir azalt" aria-disabled={!n || undefined} onClick={() => degis(n - 1)}>−</button>
        <span role="status">{n ? `Test ${n}` : 'Çözmedim'}</span>
        <button type="button" aria-label="Bir artır" aria-disabled={n >= enCok || undefined} onClick={() => degis(n + 1)}>+</button>
      </div>
      <p role="status" className="dikkat" hidden={!uyari}>{uyari}</p>
      <Dugme type="submit">Kaydet</Dugme>
      <Secenek ad="Hatırlamıyorum" sec={() => { kaydet({ tur: 'hatirlamiyor', konu: konu.ad }, 'Olsun. Koçuna not düştük, birlikte bulacaksınız.'); ac(null); }} />
      <Vazgec ac={ac} />
    </Pencere>
  );
}

function Ekle({ v, ac, kaydet, bildir }: P) {
  const [ad, setAd] = useState('');
  const [secilen, setSecilen] = useState('');
  const [yok, setYok] = useState(false);
  const [uyari, setUyari] = useState('');
  const kapat = () => ac(null);
  const var_ = (a: string) => [...v.kitaplar, ...v.onay].some((k) => ayniAd(k.ad, a));
  const aranan = sade(ad);
  const bulunan = aranan.length > 1 ? v.raf.filter((r) => sade(`${r.ad} ${r.ders}`).includes(aranan)).slice(0, 4) : [];
  const sec = (a: string) => (var_(a) ? setUyari('Bu kitap zaten kitaplığında.') : (setUyari(''), setSecilen(a)));

  if (yok)
    return (
      <Pencere key="yok" ust={secilen} baslik="Şimdi alma, önce koçunla konuş." kapat={kapat}>
        <p>Elindeki kitaplar yetiyor olabilir.</p>
        <Dugme onClick={kapat}>Tamam</Dugme>
        <Bag className="duz" onClick={() => setYok(false)}>Geri</Bag>
      </Pencere>
    );
  if (secilen)
    return (
      <Pencere key="elinde" ust={secilen} baslik="Bu kitap elinde mi?" kapat={kapat}>
        <Dugme
          onClick={() => {
            const rafta = v.raf.some((r) => ayniAd(r.ad, secilen));
            kaydet({ tur: 'ekle', ad: secilen }, rafta ? 'Yedek kitap olarak eklendi. Koçuna haber verdik.' : 'Eklendi. Koçun onaylayacak.');
            kapat();
          }}
        >
          Elimde
        </Dugme>
        <Secenek ad="Henüz almadım" sec={() => { bildir(''); setYok(true); }} />
        <Bag className="duz" onClick={() => setSecilen('')}>Geri</Bag>
      </Pencere>
    );
  const buAdla = () => (aranan.length < 3 ? setUyari('Önce kitabın adını yaz.') : sec(bulunan.find((r) => ayniAd(r.ad, ad))?.ad ?? ad.trim()));
  return (
    <Pencere key="ara" baslik="Kitap ekle" kapat={kapat} gonder={() => (bulunan.length === 1 ? sec(bulunan[0].ad) : bulunan.length ? setUyari('Listeden kitabını seç.') : buAdla())}>
      <label className="yazi">Kitabın adını ya da dersini yaz<input type="text" autoComplete="off" maxLength={60} value={ad} onChange={(e) => { setAd(e.target.value); setUyari(''); }} /></label>
      {bulunan.map((r) => <Secenek key={r.id} ad={var_(r.ad) ? `${r.ad} · Kitaplığında` : r.ad} sec={() => sec(r.ad)} />)}
      <p role="status" className="dikkat" hidden={!uyari}>{uyari}</p>
      <Dugme bos={bulunan.length > 0} onClick={buAdla}>{bulunan.length ? 'Listede yok, bu adla ekle' : 'Bu adla ekle'}</Dugme>
      <Vazgec ac={ac} />
    </Pencere>
  );
}

function Yaz({ v, acik, ac, kaydet }: Tur<'yaz'>) {
  const { eski } = acik;
  const [konu, setKonu] = useState(eski?.konu ?? '');
  const [no, setNo] = useState(eski ? String(eski.no) : '');
  const [soru, setSoru] = useState(eski ? String(eski.soru) : '');
  const [deger, setDeger] = useState<Yazilan>({ dogru: eski ? String(eski.dogru) : '', yanlis: eski ? String(eski.yanlis) : '' });
  const [uyari, setUyari] = useState('');
  const yazilan = v.onay.find((o) => o.ad === acik.ad)?.testler ?? [];
  const temiz = <T,>(f: (t: T) => void) => (t: T) => { f(t); setUyari(''); };

  function gonder() {
    if (!konu.trim()) return setUyari('Konuyu yaz.');
    if (!Number(no)) return setUyari('Test numarasını yaz.');
    if (!Number(soru)) return setUyari('Soru sayısını yaz.');
    const { sonuc, hata } = sonucHesapla(Number(soru), deger);
    if (!sonuc) return setUyari(hata);
    const test: YazilanTest = { konu: konu.trim(), no: Number(no), soru: Number(soru), dogru: sonuc.dogru, yanlis: sonuc.yanlis };
    if (yazilan.some((t) => t !== eski && t.no === test.no && ayniAd(t.konu, test.konu))) return setUyari('Bu test zaten yazılı. Düzeltmek için listeden ona dokun.');
    kaydet({ tur: 'yaz', ad: acik.ad, test, eski: eski && { konu: eski.konu, no: eski.no } }, 'Kaydedildi. Koçun onaylayınca kitabına işlenecek.');
    ac(null);
  }
  return (
    <Pencere ust={acik.ad} baslik={eski ? 'Yazdığın testi düzelt' : 'Çözdüğün testi yaz'} kapat={() => ac(null)} gonder={gonder}>
      <label className="yazi">Konu<input type="text" autoComplete="off" maxLength={60} value={konu} onChange={(e) => temiz(setKonu)(e.target.value)} /></label>
      <div className="sayi">
        <SayiAlani ad="Test no" deger={no} yaz={temiz((t: string) => setNo(sayiYaz(t, 2)))} />
        <SayiAlani ad="Kaç soru?" deger={soru} yaz={temiz((t: string) => setSoru(sayiYaz(t, 2)))} />
      </div>
      <SonucAlanlari soru={Number(soru)} deger={deger} yaz={temiz(setDeger)} uyari={uyari} />
      <Dugme type="submit">Kaydet</Dugme>
      {eski && <Secenek ad="Bu kaydı sil" sec={() => { kaydet({ tur: 'yazSil', ad: acik.ad, konu: eski.konu, no: eski.no }, 'Silindi.', { tur: 'yaz', ad: acik.ad, test: eski }); ac(null); }} />}
      <Vazgec ac={ac} />
    </Pencere>
  );
}
