import { useCallback, useEffect, useState } from 'react';
import { Bag, Dugme, Ekran, useIslem } from '../ortak/parcalar';
import { servis } from '../servis';
import { ogretmenEksigi } from './mantik';
import { Cipler, Yazi } from './Parcalar';
import type { AyirmaNedeni, KonuFarki, OgretmenSayfasi, OgretmenYaniti } from './tipler';

const NEDEN: AyirmaNedeni[] = ['Bilgi yanlış', 'Sınıfa uygun değil', 'Kaynak eksik'];
type Karar = OgretmenYaniti['konular'][number] & { ayrildi?: boolean };

/** Branş öğretmeninin bağlantıyla açtığı onay sayfası. Öğrenci bilgisi görünmez. */
export function Ogretmen({ link }: { link: string }) {
  const [sayfa, setSayfa] = useState<OgretmenSayfasi | null>();
  const [hata, setHata] = useState(false);
  const [l, setL] = useState<Karar[]>([]);
  const [kalkan, setKalkan] = useState<OgretmenYaniti['kalkan']>();
  const [bitti, setBitti] = useState(false);
  const is = useIslem();
  const yukle = useCallback(() => {
    setHata(false);
    servis.onaySayfasi(link).then((s) => { setSayfa(s); setL(s?.unite.konular.map(() => ({})) ?? []); }, () => setHata(true));
  }, [link]);
  useEffect(yukle, [yukle]);

  if (hata) return <Ekran key="hata" baslik="Sayfa açılamadı"><Dugme onClick={yukle}>Yeniden dene</Dugme></Ekran>;
  if (sayfa === undefined) return <Ekran key="yukleniyor" baslik="Konu onayı"><p role="status">Yükleniyor…</p></Ekran>;
  if (!sayfa) return <Ekran key="yok" baslik="Bu bağlantı artık geçerli değil" metin="Kullanılmış ya da kapatılmış olabilir. Gerekiyorsa yöneticiden yenisini isteyin." />;

  const { kim, unite: u } = sayfa;
  const n = l.filter((k) => !k.ayrildi).length;
  if (bitti)
    return (
      <Ekran key="bitti" baslik={n ? `${n} konu onaylandı` : 'Gönderildi'} metin={n ? `Teşekkürler. Onayladığın konular öğrencilere açıldı.${n < l.length ? ` Ayırdığın ${l.length - n} konu kapalı kaldı, nedeni yöneticiye gitti.` : ''}` : 'Ayırdığın konular kapalı kaldı.'}>
        <p>Bu sayfayı kapatabilirsin.</p>
      </Ekran>
    );
  const yaz = (i: number, f: Karar) => { setL(l.map((k, j) => (j === i ? { ...k, ...f } : k))); is.temizle(); };
  const gonder = () => {
    const nedensiz = l.findIndex((k) => k.ayrildi && !k.ayri);
    if (nedensiz >= 0) return is.uyar(`${u.konular[nedensiz].ad} için nedeni seç.`);
    const yanit: OgretmenYaniti = { konular: l.map((k) => (k.ayrildi ? { ayri: k.ayri } : { fark: k.fark, not: k.not })), kalkan };
    const eksik = ogretmenEksigi(u, yanit);
    if (eksik) return is.uyar(eksik);
    is.calistir(() => servis.onayGonder(link, yanit), (oldu) => (oldu ? setBitti(true) : setSayfa(null)));
  };
  return (
    <Ekran key="sayfa" adim={u.ders} baslik={u.ad} metin={`${kim}, bu ${l.length} konuyu kontrol eder misin?${u.esleme ? ' Her birini eski programla karşılaştır,' : ''} emin olmadığını ayır.`} uyari={is.uyari}>
      {u.konular.map((k, i) => (
        <section className="randevu" key={k.ad}>
          <div className="iki-uc"><h2>{k.ad}</h2><Bag className="kucuk" aria-label={`${k.ad}: ${l[i].ayrildi ? 'geri koy' : 'ayır'}`} onClick={() => yaz(i, { ayrildi: !l[i].ayrildi })}>{l[i].ayrildi ? 'Geri koy' : 'Ayır'}</Bag></div>
          {l[i].ayrildi ? (
            <Cipler ad="Öğrenciye kapalı kalır. Neden ayırdın?" liste={NEDEN.map((x) => [x, x] as const)} deger={l[i].ayri} sec={(ayri) => yaz(i, { ayri })} />
          ) : u.esleme && (
            <>
              <Cipler<KonuFarki> ad={k.eski ? `Eski programda: ${k.eski}` : 'Eski programda karşılığı bulunamadı'} liste={[['Aynı', 'Aynı'], ['Kısmen', 'Kısmen aynı'], ['Yeni', 'Yeni']]} deger={l[i].fark} sec={(fark) => yaz(i, { fark })} />
              {l[i].fark === 'Kısmen' && <Yazi ad="Ne değişti?" deger={l[i].not ?? ''} yaz={(not) => yaz(i, { not })} />}
            </>
          )}
        </section>
      ))}
      {u.esleme && u.kalkan && (
        <section className="randevu">
          <h2>Eski programda olup burada görünmeyen</h2>
          <Cipler ad={`${u.kalkan.ad}. Yeni programdan kalktı mı?`} liste={[['Kalktı', 'Kalktı'], ['Başka ünitede', 'Başka ünitede']]} deger={kalkan} sec={(k) => { setKalkan(k); is.temizle(); }} />
        </section>
      )}
      <p className="soluk">Kaynak: {u.kaynak}</p>
      <Dugme kapali={is.mesgul} onClick={gonder}>{is.mesgul ? 'Gönderiliyor…' : !n ? 'Hepsini ayırdım, gönder' : n < l.length ? `Kalan ${n} konuyu onayla` : `${n} konuyu onayla`}</Dugme>
      <p className="soluk">Adın, branşın ve bugünün tarihi onayla birlikte yazılır.</p>
    </Ekran>
  );
}
