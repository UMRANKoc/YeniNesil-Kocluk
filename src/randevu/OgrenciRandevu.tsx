import { useState, type ReactNode } from 'react';
import { bulunma, saate, saatte, yonelme } from '../ortak/metin';
import { gunYazisi, saatYazisi } from '../mesaj/mantik';
import { OgrenciMenusu } from '../ortak/OgrenciMenusu';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { bugunTarihi, kisaTarih, uzunTarih } from '../ortak/tarih';
import { yerineGit } from '../ortak/yol';
import type { Randevu } from '../servis';
import { acilisSaati, anYazisi, baslangic, hakVar, herHafta, katilim, nerede, ogrenciKartlari, onunde, sirala, yaklasanlar } from './mantik';
import { BaglanamadimPenceresi, Bekleme, gorusmeyiAc, Kart, SaatPenceresi, useRandevuIsi, Uyari, yeniKimlik } from './Parcalar';
import { useRandevu } from './useRandevu';

const KONULAR = ['Denemem', 'Programım', 'Özel konuşmak istiyorum'];

type Acik = { tur: 'al' } | { tur: 'konu'; yer: string } | { tur: 'degistir' | 'iptal' | 'bag' | 'velisaat'; id: string } | { tur: 'rahat'; id: string; gitti: boolean };

export function OgrenciRandevu({ oturum }: { oturum: Oturum }) {
  const d = useRandevu(oturum);
  const { veri: v, simdi } = d;
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<Acik | null>(null);
  // Görüşme penceresini bu telefonda açtı.
  const [girilen, setGirilen] = useState('');
  const kapat = () => setAcik(null);
  const is = useRandevuIsi(d, kapat, bildir);
  const ac = (a: Acik) => {
    if (d.cevrimdisi && a.tur !== 'bag' && a.tur !== 'rahat') return bildir('Bunun için internet gerekiyor.');
    is.setUyari('');
    setAcik(a);
  };

  // Haber gitmeden "haber verdik" yazmaz.
  const rahatDegil = async (id: string) => {
    if (!d.mesgul) setAcik({ tur: 'rahat', id, gitti: (await d.yap({ tur: 'yardim', id, ne: 'rahat' })) === 'oldu' });
  };

  const icerik = () => {
    if (!v) return <Bekleme defter={d} />;
    const { ayar, koc } = v;
    const geriAl = (r: Randevu) => void is.islet({ tur: 'geriAl', id: r.id }, 'Eski saatine alındı.', { pencere: false, kapildi: 'Eski saat dolmuş. Başka saat seçebilirsin.' });
    const degistirBaglari = (r: Randevu) => (
      <>
        <Bag className="kucuk" onClick={() => ac({ tur: r.tur === 'veli' ? 'velisaat' : 'degistir', id: r.id })}>Saati değiştir</Bag>
        {r.tur !== 'veli' && r.onceki?.durum === 'var' && !r.bildirim && baslangic(r.onceki) > simdi && <Bag className="kucuk" onClick={() => geriAl(r)}>Eski saatine al</Bag>}
        {r.tur !== 'veli' && <Bag className="kucuk" onClick={() => ac({ tur: 'iptal', id: r.id })}>İptal et</Bag>}
      </>
    );
    const haftalik = sirala(v.randevular.filter((r) => r.tur === 'sabit' && r.durum === 'var' && !r.onceki && onunde(ayar, r, simdi)));
    const sonrakiHafta = (r: Randevu) => haftalik.find((x) => x.id !== r.id && x.tarih > r.tarih);

    const kart = (r: Randevu): ReactNode => {
      const an = anYazisi(r, simdi);
      const bugun = an.startsWith('Bugün');
      const yer = `${koc}, ${nerede(r, ayar).toLocaleLowerCase('tr')}`;
      const velinle = r.tur === 'veli' ? 'Velinle birlikte. ' : '';
      if (r.durum === 'davet') {
        const son = (r.davetAn ?? simdi) + ayar.davetSaat * 3_600_000;
        return (
          <Kart key={r.id} tur="koyu" ust={r.onceki ? `${bulunma(kisaTarih(r.onceki.tarih))} görüşme yok, yerine` : `${koc} seninle görüşmek istiyor`} baslik={an} metin={[`${nerede(r, ayar)}.${r.konu ? ` Konu: ${r.konu}.` : ''}`, `Bu yer ${gunYazisi(son, simdi)} ${saate(saatYazisi(son))} kadar senin.`]}
            baglar={<Bag className="kucuk" onClick={() => void is.islet({ tur: 'yanit', id: r.id, yanit: 'istemiyorum' }, '', { pencere: false })}>Şimdi istemiyorum</Bag>}>
            <Dugme kapali={d.mesgul} onClick={() => void is.islet({ tur: 'yanit', id: r.id, yanit: 'uygun' }, 'Randevun hazır.', { pencere: false })}>Uygun</Dugme>
            <Dugme bos onClick={() => ac({ tur: 'degistir', id: r.id })}>Başka saat seç</Dugme>
          </Kart>
        );
      }
      if (r.durum === 'reddedildi')
        return <Kart key={r.id} tur="sakin" baslik={`Tamam, ${yonelme(koc)} ilettik.`} metin={['İstediğin zaman buradan görüşme alabilirsin.']} baglar={<Bag className="kucuk" onClick={() => geriAl(r)}>Geri al</Bag>} />;
      if (r.durum === 'iptal') {
        const s = sonrakiHafta(r);
        return <Kart key={r.id} tur="sakin" baslik={r.tur === 'sabit' ? 'Bu haftaki görüşmen iptal edildi.' : `${an} randevun iptal edildi.`} metin={[s && `Sıradaki: ${uzunTarih(s.tarih)} ${s.saat}.`]} baglar={baslangic(r) > simdi && <Bag className="kucuk" onClick={() => geriAl(r)}>Geri al</Bag>} />;
      }
      if (r.durum === 'kocIptal' || r.durum === 'olmadi') {
        const iptal = r.durum === 'kocIptal';
        return (
          <Kart key={r.id} tur="koyu" ust={an} baslik={iptal ? `${koc} bu görüşmeyi yapamıyor.` : bugun ? 'Bugün görüşemedik.' : 'Bu görüşme olmadı.'} metin={[iptal ? 'Yerine başka bir saat seçebilirsin.' : 'Yeni bir saatte buluşalım.']}>
            <Dugme onClick={() => ac({ tur: 'degistir', id: r.id })}>Yeni saat seç</Dugme>
          </Kart>
        );
      }
      const hal = katilim(ayar, r, simdi);
      if (r.goruntulu && hal === 'acik') {
        const katil = () => { gorusmeyiAc(r, r.yardim === 'yedek', bildir); setGirilen(r.id); };
        const bag = <Dugme bos onClick={() => ac({ tur: 'bag', id: r.id })}>Bağlanamadım</Dugme>;
        const rahat = (
          <Bag
            className="kucuk"
            onClick={() => rahatDegil(r.id)}
          >
            Şu an rahat konuşamıyorum
          </Bag>
        );
        if (r.yardim === 'ara')
          return (
            <Kart key={r.id} tur="koyu" ust={an} baslik={`${yonelme(koc)} ilettik.`} metin={['Müsait olunca seni arayacak. Telefonun yanında olsun.']}>
              <Dugme bos kapali={d.mesgul} onClick={() => { katil(); void d.yap({ tur: 'yardim', id: r.id, ne: undefined }); }}>Yine de katılmayı dene</Dugme>
            </Kart>
          );
        if (girilen === r.id)
          return (
            <Kart key={r.id} tur="koyu" ust="Görüşme ayrı pencerede açıldı" baslik={`${koc} seni birazdan içeri alacak.`} metin={['Önceki görüşme uzamış olabilir. Pencereyi açık tut.']} baglar={rahat}>
              <Dugme onClick={katil}>Görüşmeyi yeniden aç</Dugme>
              {bag}
            </Kart>
          );
        return (
          <Kart key={r.id} tur="koyu" ust={velinle + yer} baslik={an} metin={['Kayıt yapılmaz. Kameranı açmak zorunda değilsin.']} baglar={rahat}>
            <Dugme onClick={katil}>Görüşmeye katıl</Dugme>
            {bag}
          </Kart>
        );
      }
      const s = r.tur === 'sabit' && r.onceki ? sonrakiHafta(r) : undefined;
      // Haftalık görüşme, altındaki satırdan değiştirilir.
      const satirda = r.tur === 'sabit' && !r.onceki;
      return (
        <Kart
          key={r.id}
          tur={r.tur === 'ogrenci' ? '' : 'koyu'}
          ust={r.tur === 'ogrenci' ? undefined : bugun ? velinle + yer : 'Randevun'}
          baslik={an}
          metin={[
            (!bugun || r.tur === 'ogrenci') && `${yer}.${r.konu ? ` Konu: ${r.konu}.` : ''}`,
            r.goruntulu && bugun && `Katılma düğmesi ${saatte(acilisSaati(ayar, r))} açılır.`,
            !!r.onceki && !!r.bildirim && `${koc} saati değiştirdi. Eskisi: ${anYazisi(r.onceki, simdi)}.`,
            s && `Yalnız bu görüşme değişti. Sonraki: ${uzunTarih(s.tarih)} ${s.saat}.`,
          ]}
          baglar={!satirda && baslangic(r) > simdi && degistirBaglari(r)}
        />
      );
    };

    const kartlar = ogrenciKartlari(ayar, v.randevular, simdi);
    const velinin = sirala(v.randevular.filter((r) => r.tur === 'veli' && r.durum === 'var' && onunde(ayar, r, simdi)));
    const benim = kartlar.filter((r) => r.tur === 'ogrenci');
    const sabit = haftalik[0];
    const son = sirala(v.randevular.filter((r) => r.not && r.tarih <= v.tarih)).at(-1);
    const yerVar = v.yerler.some((y) => y.kime === 'ogrenci');
    return (
      <>
        {kartlar.filter((r) => r.tur !== 'ogrenci').map(kart)}
        {velinin.length > 0 && (
          <section className="liste">
            <h2>Velinin aldığı randevu</h2>
            {velinin.map((r) => {
              if (r.katilan === 'birlikte' && r.goruntulu && katilim(ayar, r, simdi) === 'acik') return kart(r);
              const sen = r.katilan === 'birlikte';
              return (
                <Kart
                  key={r.id}
                  baslik={anYazisi(r, simdi)}
                  metin={[sen ? `Sen de katılıyorsun. ${nerede(r, ayar)}.` : 'Velin tek başına görüşecek. Sen katılmıyorsun.', sen && { tamam: 'Tamam dedin.', degisti: 'Yeni saati veline bildirdik.', uymuyor: `Saat sana uymuyor. ${yonelme(koc)} ilettik.`, yok: '' }[r.veliYanit ?? 'yok']]}
                  baglar={sen && r.veliYanit && <Bag className="kucuk" onClick={() => ac({ tur: 'velisaat', id: r.id })}>Saati değiştir</Bag>}
                >
                  {sen && !r.veliYanit && (
                    <div className="yan-yana">
                      <Dugme bos kapali={d.mesgul} onClick={() => void is.islet({ tur: 'yanit', id: r.id, yanit: 'tamam' }, '', { pencere: false })}>Tamam</Dugme>
                      <Dugme bos onClick={() => ac({ tur: 'velisaat', id: r.id })}>Bu saat bana uymuyor</Dugme>
                    </div>
                  )}
                </Kart>
              );
            })}
          </section>
        )}
        {benim.length > 0 && <section className="liste"><h2>Senin aldığın randevu</h2>{benim.map(kart)}</section>}
        {sabit && kartlar.some((r) => r.id === sabit.id) && (
          <section className="gorusme">
            <div><strong>{herHafta(sabit)}</strong><span className="soluk">Sabit saatin</span></div>
            <Bag className="kucuk" onClick={() => ac({ tur: 'degistir', id: sabit.id })}>Bu haftayı değiştir</Bag>
          </section>
        )}
        {hakVar(ayar, v.randevular, simdi, false) && (
          <Kart baslik={sabit ? 'Ayrıca konuşmak ister misin?' : 'Randevun yok.'} metin={[v.bekliyor && (yerVar ? 'Beklediğin yer açıldı.' : 'Yer açılınca haber vereceğiz.'), !v.bekliyor && sabit && 'Sabit saatinin dışında bir randevu alabilirsin.']}>
            {(!v.bekliyor || yerVar) && <Dugme bos={!!sabit} onClick={() => ac({ tur: 'al' })}>Görüşme al</Dugme>}
          </Kart>
        )}
        {son?.not && (
          <section className="liste">
            <h2>Son görüşme, {kisaTarih(son.tarih)}</h2>
            <dl className="gorusme-notu">
              {([['Karar', son.not.karar], ['Ödev', son.not.odev], ['Sonraki tarih', son.not.sonraki]] as const).map(([ad, m]) => m && <div key={ad}><dt>{ad}</dt><dd>{m}</dd></div>)}
            </dl>
          </section>
        )}
      </>
    );
  };

  const pencere = () => {
    if (!acik || !v) return null;
    const { ayar, koc } = v;
    const bosluk = v.yerler.filter((y) => y.kime === 'ogrenci');
    const r = 'id' in acik ? v.randevular.find((x) => x.id === acik.id) : undefined;
    const ben = v.randevular[0];
    const alt = (x?: Randevu) => (x ? nerede(x, ayar) : ben ? nerede(v.randevular.find((o) => o.tur !== 'veli') ?? ben, ayar) : `${ayar.sure} dakika`);
    const dolu = (ek?: ReactNode) => (
      <Pencere baslik="Bu hafta yer kalmadı." kapat={kapat}>
        <p>{v.bekliyor ? 'Yer açılınca haber vereceğiz.' : 'Bir yer açılırsa sana haber veririz.'}</p>
        <Uyari>{is.uyari}</Uyari>
        {!v.bekliyor && <Dugme kapali={d.mesgul} onClick={() => void is.islet({ tur: 'bekle' }, 'Tamam. Yer açılınca haber vereceğiz.')}>Yer açılınca haber ver</Dugme>}
        {ek}
        <Bag className="duz" onClick={kapat}>Kapat</Bag>
      </Pencere>
    );
    const gorusmeyelim = r && r.tur === 'sabit' && r.durum === 'var' && <Dugme bos onClick={() => ac({ tur: 'iptal', id: r.id })}>Bu hafta görüşmeyelim</Dugme>;

    if (acik.tur === 'al')
      return bosluk.length ? <SaatPenceresi key="al" ust="Adım 1 / 2" baslik="Hangi saat sana uyar?" yerler={bosluk} alt={alt()} dugme="Devam" uyari={is.uyari} sec={(yer) => ac({ tur: 'konu', yer })} kapat={kapat} /> : dolu();
    if (acik.tur === 'konu') {
      const yer = bosluk.find((y) => y.id === acik.yer);
      return (
        <KonuPenceresi
          saat={yer ? anYazisi(yer, simdi) : ''}
          mesgul={d.mesgul}
          uyari={is.uyari}
          geri={() => ac({ tur: 'al' })}
          kapat={kapat}
          al={(konu) => void is.islet({ tur: 'al', id: yeniKimlik(), yer: acik.yer, konu }, 'Randevun hazır. Bir gün ve 15 dakika önce hatırlatırız.')}
        />
      );
    }
    if (!r) return null;
    if (acik.tur === 'degistir')
      return bosluk.length
        ? <SaatPenceresi key="deg" ust={r.tur === 'sabit' ? 'Yalnız bu görüşme değişir' : `Şu an: ${anYazisi(r, simdi)}`} baslik="Hangi saat sana uyar?" yerler={bosluk} alt={alt(r)} dugme="Saati değiştir" uyari={is.uyari} mesgul={d.mesgul} kapat={kapat} sec={(yer) => void is.islet({ tur: 'degistir', id: r.id, yer }, `Saatin değişti. ${yonelme(koc)} haber verdik.`)}>{gorusmeyelim}</SaatPenceresi>
        : dolu(gorusmeyelim);
    if (acik.tur === 'velisaat') {
      const yerler = v.yerler.filter((y) => y.kime === 'veli');
      const uymuyor = <Dugme bos={yerler.length > 0} kapali={d.mesgul} onClick={() => void is.islet({ tur: 'yanit', id: r.id, yanit: 'uymuyor' }, `${yonelme(koc)} ilettik.`)}>Hiçbiri uymuyor</Dugme>;
      if (!yerler.length)
        return <Pencere ust="Velinle birlikte görüşme" baslik="Başka boş akşam saati yok." kapat={kapat}><Uyari>{is.uyari}</Uyari>{uymuyor}<Bag className="duz" onClick={kapat}>Vazgeç</Bag></Pencere>;
      return <SaatPenceresi key="veli" ust="Velinle birlikte görüşme" baslik="Hangi saat sana uyar?" metin="Yeni saati veline bildiririz." yerler={yerler} alt="Görüntülü" dugme="Saati değiştir" uyari={is.uyari} mesgul={d.mesgul} kapat={kapat} sec={(yer) => void is.islet({ tur: 'degistir', id: r.id, yer }, 'Saat değişti. Yeni saati veline bildirdik.')}>{uymuyor}</SaatPenceresi>;
    }
    if (acik.tur === 'iptal')
      return (
        <Pencere ust={anYazisi(r, simdi)} baslik="Randevuyu iptal edelim mi?" kapat={kapat}>
          <p>Nedenini sormuyoruz. {r.tur === 'sabit' ? 'Sabit saatin haftaya aynen sürer.' : 'İstersen yerine başka saat seçebilirsin.'}</p>
          <Uyari>{is.uyari}</Uyari>
          <Dugme onClick={() => ac({ tur: 'degistir', id: r.id })}>Başka saat seç</Dugme>
          <Dugme bos kapali={d.mesgul} onClick={() => void is.islet({ tur: 'iptal', id: r.id }, 'Randevu iptal edildi.', r.tur === 'ogrenci' ? { geri: () => void is.islet({ tur: 'geriAl', id: r.id }, 'Randevun duruyor.', { pencere: false }) } : {})}>İptal et</Dugme>
          <Bag className="duz" onClick={kapat}>Vazgeç</Bag>
        </Pencere>
      );
    if (acik.tur === 'bag') return <BaglanamadimPenceresi r={r} koc={koc} defter={d} girdi={() => setGirilen(r.id)} kapat={kapat} bildir={bildir} />;
    if (acik.tur !== 'rahat') return null;
    if (!acik.gitti)
      return (
        <Pencere baslik={d.cevrimdisi ? 'İnternet yok. Haber gitmedi.' : 'Haber gitmedi.'} kapat={kapat}>
          <p>Görüşmeye giremezsen {koc} seni telefonla arar.</p>
          <Dugme kapali={d.mesgul} onClick={() => rahatDegil(r.id)}>{d.mesgul ? 'Haber gidiyor…' : 'Yeniden dene'}</Dugme>
          <Bag className="duz" onClick={kapat}>Kapat</Bag>
        </Pencere>
      );
    return (
      <Pencere ust={`${yonelme(koc)} haber verdik. Velin bunu görmez.`} baslik="Nasıl devam edelim?" kapat={kapat}>
        <Dugme onClick={() => { gorusmeyiAc(r, false, bildir); setGirilen(r.id); kapat(); }}>Kameram kapalı katılayım</Dugme>
        <Dugme bos onClick={() => ac({ tur: 'degistir', id: r.id })}>Başka saat seç</Dugme>
        <Bag className="duz" onClick={kapat}>Kapat</Bag>
      </Pencere>
    );
  };

  const yakin = v && yaklasanlar(v.ayar, v.randevular, simdi)[0];
  return (
    <div className="sayfa bugun menulu">
      <header className="geri-baslik">
        <Bag className="kucuk duz" onClick={() => yerineGit('')}><span aria-hidden="true">‹ </span>Bugün</Bag>
        <h1>Görüşme<span>{uzunTarih(bugunTarihi(new Date(simdi)))}</span></h1>
      </header>
      <main>
        {d.cevrimdisi && v && <p className="uyari">İnternet yok.{yakin && ` Randevun duruyor: ${anYazisi(yakin, simdi).replace('Bugün', 'bugün')}.`}</p>}
        {icerik()}
      </main>
      <OgrenciMenusu bolum="Bugün" bildir={bildir} />
      {pencere()}
      {bildirim}
    </div>
  );
}

function KonuPenceresi({ saat, uyari, mesgul, al, geri, kapat }: { saat: string; uyari: string; mesgul: boolean; al: (konu?: string) => void; geri: () => void; kapat: () => void }) {
  const [konu, setKonu] = useState('');
  return (
    <Pencere ust={saat || 'Adım 2 / 2'} baslik="Ne konuşalım?" kapat={kapat} gonder={() => al(konu || undefined)}>
      <p>Seçmeden de alabilirsin. Velin saati görür, konuyu görmez.</p>
      <div role="radiogroup" aria-labelledby="pencere-baslik">
        {KONULAR.map((k) => <label className="secim" key={k}><input type="radio" name="konu" checked={konu === k} onChange={() => setKonu(k)} /><span><strong>{k}</strong></span></label>)}
      </div>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit" kapali={mesgul}>{mesgul ? 'Randevu alınıyor…' : 'Randevuyu al'}</Dugme>
      <div className="alt-sira"><Bag className="kucuk duz" onClick={geri}>Geri</Bag><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Pencere>
  );
}
