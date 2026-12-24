import { useState } from 'react';
import { daDe, iyelik, saatte, yonelme } from '../ortak/metin';
import { useMesajlar } from '../mesaj/MesajSaglayici';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { bugunTarihi, gunEkle, kisaTarih, uzunTarih } from '../ortak/tarih';
import { git, yerineGit } from '../ortak/yol';
import type { Randevu } from '../servis';
import { VeliMenusu } from '../veli/VeliMenusu';
import { acilisSaati, anYazisi, baslangic, hakVar, katilim, onunde, sirala, yaklasanlar } from './mantik';
import { BaglanamadimPenceresi, Bekleme, gorusmeyiAc, Kart, SaatPenceresi, useRandevuIsi, Uyari, yeniKimlik } from './Parcalar';
import { useRandevu } from './useRandevu';

type Katilan = NonNullable<Randevu['katilan']>;
/** Alınan ya da değiştirilen randevu. id varsa yalnız saati değişir. */
interface Secim { id?: string; cocuk?: string; katilan?: Katilan; yer?: string }
type Acik = { tur: 'cocuk' | 'kim' | 'saat' | 'ozet'; s: Secim } | { tur: 'iptal'; id: string } | { tur: 'bag'; id: string };

export function VeliRandevu({ oturum }: { oturum: Oturum }) {
  const d = useRandevu(oturum);
  const { veri: v, simdi } = d;
  const mesajlar = useMesajlar();
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<Acik | null>(null);
  const kapat = () => setAcik(null);
  const is = useRandevuIsi(d, kapat, bildir, true);
  const ac = (a: Acik) => {
    if (d.cevrimdisi && a.tur !== 'bag') return bildir('Bunun için internet gerekiyor. Hiçbir şey değişmedi.');
    is.setUyari('');
    setAcik(a);
  };
  const cocuklar = v?.cocuklar ?? [];
  const tek = cocuklar.length === 1;
  const basla = () => ac(tek ? { tur: 'kim', s: { cocuk: cocuklar[0].id } } : { tur: 'cocuk', s: {} });
  const adim = (n: number) => `Adım ${tek ? n - 1 : n} / ${tek ? 2 : 3}`;
  const adi = (id?: string) => cocuklar.find((c) => c.id === id)?.ad ?? '';
  const yazismaAc = () => git('mesajlar' + (tek ? `/${oturum.kullaniciAdi}_${cocuklar[0].id}` : ''));

  const icerik = () => {
    if (!v) return <Bekleme defter={d} siz />;
    const { ayar, koc } = v;
    const benim = sirala(v.randevular.filter((r) => r.tur === 'veli' && (r.durum === 'var' ? onunde(ayar, r, simdi) : r.durum !== 'iptal' && baslangic(r) > simdi - 7 * 86_400_000)));
    const degistir = (r: Randevu) => ac({ tur: 'saat', s: { id: r.id, cocuk: r.ogrenciId, katilan: r.katilan } });

    const kart = (r: Randevu) => {
      const an = anYazisi(r, simdi);
      const birlikte = r.katilan === 'birlikte';
      const baglar = <><Bag className="kucuk" onClick={() => degistir(r)}>Saati değiştir</Bag><Bag className="kucuk" onClick={() => ac({ tur: 'iptal', id: r.id })}>İptal et</Bag></>;
      if (r.durum !== 'var')
        return (
          <Kart key={r.id} tur="koyu" ust={an} baslik={r.durum === 'olmadi' ? 'Görüşme olmadı.' : `${koc} bu görüşmeyi yapamıyor.`} metin={['Yerine başka bir saat seçebilirsiniz.']}>
            <Dugme onClick={() => degistir(r)}>Yeni saat seçin</Dugme>
          </Kart>
        );
      if (katilim(ayar, r, simdi) === 'acik') {
        if (r.yardim === 'ara')
          return (
            <Kart key={r.id} tur="koyu" ust={an} baslik={`${yonelme(koc)} ilettik.`} metin={['Müsait olunca sizi arayacak. Telefonunuz yanınızda olsun.']}>
              <Dugme bos kapali={d.mesgul} onClick={() => { gorusmeyiAc(r, false, bildir); void d.yap({ tur: 'yardim', id: r.id, ne: undefined }); }}>Yine de katılmayı deneyin</Dugme>
            </Kart>
          );
        return (
          <Kart key={r.id} tur="koyu" ust={`Sizin randevunuz, ${birlikte ? r.ogrenci + ' ile birlikte' : 'yalnız siz'}`} baslik={an} metin={[`${koc}, görüntülü, ${ayar.sure} dakika. Kayıt yapılmaz.`]} baglar={baslangic(r) > simdi && baglar}>
            <Dugme onClick={() => gorusmeyiAc(r, r.yardim === 'yedek', bildir)}>Görüşmeye katılın</Dugme>
            <Dugme bos onClick={() => ac({ tur: 'bag', id: r.id })}>Bağlanamadım</Dugme>
          </Kart>
        );
      }
      const degisti = r.yeni && r.onceki;
      return (
        <Kart
          key={r.id}
          tur="koyu"
          ust="Sizin randevunuz"
          baslik={an}
          metin={[
            `${r.ogrenci} hakkında, görüntülü. ${birlikte ? `${r.ogrenci} ile birlikte katılıyorsunuz.` : 'Yalnız siz katılıyorsunuz.'}`,
            r.veliYanit === 'uymuyor' && `Bu saat ${yonelme(r.ogrenci)} uymuyor. Birlikte başka saat seçebilirsiniz.`,
            degisti ? `Saat değişti. Eskisi: ${anYazisi(degisti, simdi)}.` : an.startsWith('Bugün') ? `Katılma düğmesi ${saatte(acilisSaati(ayar, r))} açılır.` : `Katılma düğmesi görüşmeden ${ayar.onceAc} dakika önce burada açılır.`,
          ]}
          baglar={baglar}
        >
          {degisti && <Dugme kapali={d.mesgul} onClick={() => void is.islet({ tur: 'gordum', id: r.id }, '', { pencere: false })}>Tamam</Dugme>}
        </Kart>
      );
    };

    return (
      <>
        {benim.map(kart)}
        {benim.length === 0 && hakVar(ayar, v.randevular, simdi, true) && (
          <Kart tur="koyu" ust="Sizin randevunuz" baslik={v.bekliyor ? 'Akşam yeri bekliyorsunuz.' : 'Randevunuz yok.'} metin={[v.bekliyor ? 'Daha erken bir akşam yeri açılırsa haber vereceğiz.' : `${koc} akşam saatlerinde velilere yer ayırıyor.`]}>
            <Dugme onClick={basla}>Randevu alın</Dugme>
          </Kart>
        )}
        <section className="liste">
          <h2>{tek ? 'Çocuğunuzun' : 'Çocuklarınızın'} görüşmeleri</h2>
          <div className="gorusme-satirlari">
            {cocuklar.map((c) => {
              const l = v.randevular.filter((r) => r.tur !== 'veli' && r.ogrenciId === c.id);
              const iptal = sirala(l.filter((r) => (r.durum === 'iptal' || r.durum === 'kocIptal') && r.tarih >= v.tarih))[0];
              const satir = yaklasanlar(ayar, l, simdi).map((r) => `${anYazisi(r, simdi)}, ${koc} ile görüşme${r.goruntulu ? '' : ', kurumda'}`);
              if (iptal) satir.unshift(`${anYazisi(iptal, simdi)} görüşmesi yapılmayacak.`);
              return <div key={c.id}><span><strong>{c.ad}</strong>{(satir.length ? satir : ['Yaklaşan görüşmesi yok']).map((s) => <small key={s}>{s}</small>)}</span></div>;
            })}
          </div>
        </section>
        <Kart tur="sakin" metin={['Görüşme notu öğrenciyle koç arasında kalır. Sorunuz varsa ya da bir saat uymuyorsa hocaya yazın.']} baglar={<Bag className="kucuk" onClick={yazismaAc}>Hocaya yazın{mesajlar.yeni ? ' (yeni mesaj var)' : ''}</Bag>} />
      </>
    );
  };

  const pencere = () => {
    if (!acik || !v) return null;
    const { ayar, koc } = v;
    if (acik.tur === 'bag' || acik.tur === 'iptal') {
      const r = v.randevular.find((x) => x.id === acik.id);
      if (!r) return null;
      if (acik.tur === 'bag') return <BaglanamadimPenceresi siz r={r} koc={koc} defter={d} girdi={() => {}} kapat={kapat} bildir={bildir} />;
      return (
        <Pencere ust={anYazisi(r, simdi)} baslik="Randevuyu iptal edelim mi?" kapat={kapat}>
          {r.katilan === 'birlikte' && <p>{daDe(r.ogrenci)} katılacaktı. Onun ekranından da kalkar.</p>}
          <Uyari>{is.uyari}</Uyari>
          <Dugme onClick={() => ac({ tur: 'saat', s: { id: r.id, cocuk: r.ogrenciId, katilan: r.katilan } })}>Başka saat seçeyim</Dugme>
          <Dugme bos kapali={d.mesgul} onClick={() => void is.islet({ tur: 'iptal', id: r.id }, 'Randevunuz iptal edildi.', { geri: () => void is.islet({ tur: 'geriAl', id: r.id }, 'Randevunuz duruyor.', { pencere: false, kapildi: 'Bu saat az önce doldu. Yeni randevu alabilirsiniz.' }) })}>İptal et</Dugme>
          <Bag className="duz" onClick={kapat}>Vazgeç</Bag>
        </Pencere>
      );
    }
    const { s } = acik;
    if (acik.tur === 'cocuk')
      return <Secenekler key="cocuk" ust={adim(1)} baslik="Hangi çocuğunuz için?" liste={cocuklar.map((c) => [c.id, c.ad, c.sinif])} ilk={s.cocuk} kapat={kapat} sec={(cocuk) => ac({ tur: 'kim', s: { ...s, cocuk } })} />;
    if (acik.tur === 'kim')
      return (
        <Secenekler
          key="kim"
          ust={adim(2)}
          baslik="Kim katılacak?"
          liste={[['veli', 'Yalnız ben', `${adi(s.cocuk)} katılmaz, randevuyu görür`], ['birlikte', `${adi(s.cocuk)} ile birlikte`, `${daDe(adi(s.cocuk))} katılır`]]}
          ilk={s.katilan}
          kapat={kapat}
          geri={tek ? undefined : () => ac({ tur: 'cocuk', s })}
          sec={(k) => ac({ tur: 'saat', s: { ...s, katilan: k as Katilan } })}
        />
      );
    if (acik.tur === 'saat') {
      const yerler = v.yerler;
      const geri = s.id ? undefined : <Bag className="kucuk duz" onClick={() => ac({ tur: 'kim', s })}>Geri</Bag>;
      const bekle = !v.bekliyor && <Dugme bos={yerler.length > 0} kapali={d.mesgul} onClick={() => void is.islet({ tur: 'bekle' }, 'Tamam. Yer açılınca haber vereceğiz.')}>{yerler.length ? 'Daha erken yer açılırsa haber verin' : 'Yer açılınca haber verin'}</Dugme>;
      // Bir haftadan önce yer yoksa ilk boş akşam söylenir.
      if (!yerler.length || yerler[0].tarih >= gunEkle(v.tarih, 7))
        return (
          <Pencere ust="Yakın akşam yerleri doldu" baslik={yerler.length ? `İlk boş akşam: ${uzunTarih(yerler[0].tarih)} ${yerler[0].saat}` : 'Boş akşam yeri yok.'} kapat={kapat}>
            <Uyari>{is.uyari}</Uyari>
            {yerler.length > 0 && <Dugme onClick={() => ac({ tur: 'ozet', s: { ...s, yer: yerler[0].id } })}>Bu saati alın</Dugme>}
            {bekle}
            <div className="alt-sira">{geri}<Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
          </Pencere>
        );
      return <SaatPenceresi key="saat" siz ust={s.id ? 'Yeni saat' : adim(3)} baslik="Hangi akşam uyar?" yerler={yerler} alt={`Görüntülü, ${ayar.sure} dakika`} dugme="Devam" ilk={s.yer} uyari={is.uyari} kapat={kapat} altYazi={geri} sec={(yer) => ac({ tur: 'ozet', s: { ...s, yer } })} />;
    }
    const yer = v.yerler.find((y) => y.id === s.yer);
    const ad = adi(s.cocuk);
    return (
      <Pencere baslik="Her şey doğru mu?" kapat={kapat}>
        <dl className="gorusme-notu">
          {[['Çocuğunuz', ad], ['Katılan', s.katilan === 'veli' ? 'Yalnız siz' : `Siz ve ${ad}`], ['Saat', yer ? anYazisi(yer, simdi) : 'Doldu'], ['Yer', `Görüntülü, ${ayar.sure} dakika`]].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}
        </dl>
        <p>{ad} bu randevuyu kendi ekranında görür.</p>
        <Uyari>{is.uyari}</Uyari>
        <Dugme
          kapali={d.mesgul || !yer}
          onClick={() => yer && void is.islet(
            s.id ? { tur: 'degistir', id: s.id, yer: yer.id } : { tur: 'al', id: yeniKimlik(), yer: yer.id, cocuk: s.cocuk, katilan: s.katilan },
            s.id ? 'Randevunuzun saati değişti.' : `Randevunuz hazır. Bir gün ve ${ayar.onceAc} dakika önce hatırlatırız.`,
          )}
        >
          {d.mesgul ? 'Kaydediliyor…' : s.id ? 'Saati değiştirin' : 'Randevuyu alın'}
        </Dugme>
        <div className="alt-sira"><Bag className="kucuk duz" onClick={() => ac({ tur: 'saat', s })}>Geri</Bag><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
      </Pencere>
    );
  };

  const yakin = v && yaklasanlar(v.ayar, v.randevular, simdi)[0];
  return (
    <div className="koc veli">
      <main>
        <div className="sutun">
          <header><h1>Randevu</h1><p>{uzunTarih(bugunTarihi(new Date(simdi)))}</p></header>
          {d.cevrimdisi && v && <p className="uyari">İnternet yok. Şu an değişiklik yapamazsınız.{yakin && ` ${iyelik(yakin.ogrenci)} görüşmesi duruyor: ${yakin.tarih === v.tarih ? 'bugün' : kisaTarih(yakin.tarih)} ${yakin.saat}.`}</p>}
          {icerik()}
        </div>
      </main>
      <VeliMenusu bolum={3} ac={(i) => (i === 2 ? yazismaAc() : i === 1 ? git('denemeler') : i === 0 && yerineGit(''))} />
      {pencere()}
      {bildirim}
    </div>
  );
}

function Secenekler({ ust, baslik, liste, ilk = '', sec, geri, kapat }: { ust: string; baslik: string; liste: string[][]; ilk?: string; sec: (id: string) => void; geri?: () => void; kapat: () => void }) {
  const [secim, setSecim] = useState(ilk);
  const [uyari, setUyari] = useState('');
  return (
    <Pencere ust={ust} baslik={baslik} kapat={kapat} gonder={() => (secim ? sec(secim) : setUyari('Önce birini seçin.'))}>
      <div role="radiogroup" aria-labelledby="pencere-baslik">
        {liste.map(([id, ad, alt]) => <label className="secim" key={id}><input type="radio" name="secenek" checked={secim === id} onChange={() => { setSecim(id); setUyari(''); }} /><span><strong>{ad}</strong><small>{alt}</small></span></label>)}
      </div>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">Devam</Dugme>
      <div className="alt-sira">{geri && <Bag className="kucuk duz" onClick={geri}>Geri</Bag>}<Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Pencere>
  );
}
