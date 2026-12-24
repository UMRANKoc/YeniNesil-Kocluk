import { useState } from 'react';
import { KocDuzeni } from '../koc/KocDuzeni';
import { useKilit } from '../koc/Kilit';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim, useIslem } from '../ortak/parcalar';
import { sayiIyelik, yonelme } from '../ortak/metin';
import { bugunTarihi, gunEkle, haftaYazisi, kisaTarih, saatYaz } from '../ortak/tarih';
import { git, yerineGit } from '../ortak/yol';
import { BaslangicYanitlari } from './BaslangicYanitlari';
import { useMesajlar } from '../mesaj/MesajSaglayici';
import { servis, type BaslangicKarari, type ProgramBilgisi, type ProgramTaslagi } from '../servis';
import {
  bekleyenVar, dakika, dersVar, gonderEngeli, gundekiler, gune, GUNLER, ilkBosGun, kaynakYazisi, kilitli,
  nedenYazisi, oneriKur, onerilenSayi, otomatikGerekce, sinir, soruYazisi, tavan,
} from './mantik';
import { ProgramPenceresi, type Acik } from './Pencereler';
import { useProgram } from './useProgram';

const CEVRIMDISI_GONDERILMIS = 'İnternet yok. Gönderilmiş program bağlanınca değişir.';

/** Bir öğrencinin haftası: öneriyle açılır, koç düzeltip gönderir. */
export function Program({ oturum, ogrenci }: { oturum: Oturum; ogrenci: string }) {
  const p = useProgram(oturum, ogrenci);
  const { bilgi: b, taslak: t } = p;
  const kilit = useKilit(oturum);
  const [bildirim, bildir] = useBildirim();
  const mesajlar = useMesajlar();
  const [acik, setAcik] = useState<Acik | null>(null);
  const islem = useIslem();
  if (kilit) return kilit;

  // Koç başlangıç yanıtlarına bakmadan ilk öneri açılmaz.
  const yanitlar = p.hal === 'hazir' && b?.durum === 'hazir' ? b.baslangic : undefined;
  const duzenlenir = p.hal === 'hazir' && b?.durum === 'hazir' && !!t && !yanitlar?.bekliyor;
  // Gönderilmiş programda değişiklik hemen öğrenciye geçer, bu yüzden internet ister.
  const degisir = !(b?.gonderim && p.cevrimdisi);
  const ac = (a: Acik) => {
    if (!degisir) return bildir(CEVRIMDISI_GONDERILMIS);
    bildir('');
    islem.temizle();
    setAcik(a);
  };
  const uygula = (yeni: ProgramTaslagi, mesaj: string) => {
    if (!t) return;
    setAcik(null);
    if (!degisir) return bildir(CEVRIMDISI_GONDERILMIS);
    islem.temizle();
    p.degistir(yeni);
    bildir(mesaj, () => p.degistir(t));
  };

  const pencere = duzenlenir && acik && <ProgramPenceresi key={JSON.stringify(acik)} acik={acik} b={b} t={t} uygula={uygula} ac={setAcik} kapat={() => setAcik(null)} bildirim={bildirim} />;

  function gonder() {
    const engel = gonderEngeli(b!, t!);
    if (engel) return bekleyenVar(b!, t!) ? ac({ tur: 'karar' }) : bildir(engel);
    bildir('');
    setAcik(null);
    islem.calistir(() => p.sunucuda((x, y) => servis.programGonder(oturum, ogrenci, x.hafta, y)), () => {});
  }
  const geriCek = () => {
    bildir('');
    setAcik(null);
    islem.calistir(() => p.sunucuda((x) => servis.programGeriCek(oturum, ogrenci, x.hafta)), (yeni) => bildir(yeni.gonderim ? `${yeni.ogrenci.ad} bir göreve başladı. Program geri alınamaz.` : `Geri alındı. ${yeni.ogrenci.ad} programı görmüyor.`));
  };
  const karar = (k: BaslangicKarari) => islem.calistir(() => p.sunucuda(() => servis.baslangicKarar(oturum, ogrenci, k)), () => {});
  const sirada = () =>
    islem.calistir(() => servis.programListesi(oturum), ({ kisiler }) => {
      const k = kisiler.find((x) => x.id !== ogrenci);
      yerineGit(k ? 'program/' + k.id : 'program');
    });

  return (
    <KocDuzeni
      bolum="Program"
      pencere={pencere}
      bosYan={duzenlenir ? 'Bir göreve ya da “Görev ekle”ye bas, burada açılsın. Hafta yerinde kalır.' : ''}
      alt={duzenlenir && <Gonderme b={b} t={t} p={p} islem={islem} gonder={gonder} geriCek={geriCek} sirada={sirada} />}
      bildirim={bildirim}
    >
      <header>
        <Bag className="kucuk duz" onClick={() => git('program')}><span aria-hidden="true">‹ </span>Programı hazır olmayanlar</Bag>
        <h1>{b ? <>{b.ogrenci.ad} <span className="soluk">{b.ogrenci.sinif}</span></> : 'Haftalık program'}</h1>
        {b && <strong>{haftaYazisi(b.hafta)}</strong>}
        {duzenlenir && <p>{b.gonderim ? 'Gönderildi. Değişiklikleri öğrenci hemen görür.' : `Taslak. ${b.ogrenci.ad} henüz görmüyor.`}</p>}
      </header>

      {p.cevrimdisi && duzenlenir && <p className="uyari">{b.gonderim ? CEVRIMDISI_GONDERILMIS : 'İnternet yok. Taslağın bu cihazda duruyor. Bağlanınca gönderebilirsin.'}</p>}

      {p.hal === 'hata' && (
        <section className="bilgi">
          <h2>Programı şu an açamadık.</h2>
          <p>Taslağın duruyor.</p>
          <Dugme onClick={p.yenile}>Yeniden dene</Dugme>
        </section>
      )}
      {p.hal === 'yukleniyor' && (
        <>
          <p role="status" className="satir"><strong>Program hazırlanıyor…</strong></p>
          <div aria-hidden="true" className="iskelet kart" />
          <div aria-hidden="true" className="iskelet" />
        </>
      )}
      {p.hal === 'hazir' && b?.durum === 'sorularYanitsiz' && (
        <section className="bilgi">
          <h2>Öneri hazırlanamadı.</h2>
          <p>{b.ogrenci.ad} başlangıç sorularını henüz yanıtlamadı.</p>
          <Dugme onClick={() => { mesajlar.taslakYaz(ogrenci, (t) => ({ yazi: t.yazi || 'Başlangıç soruların bekliyor. Uygun olunca yanıtlar mısın?' })); git('mesajlar/' + ogrenci); }}>Öğrenciye hatırlat</Dugme>
          <Dugme bos onClick={() => bildir('Birlikte doldurma, öğrenci sayfasıyla birlikte gelecek.')}>Birlikte dolduralım</Dugme>
        </section>
      )}
      {p.hal === 'hazir' && b?.durum === 'dersProgramiYok' && (
        <section className="bilgi">
          <h2>Dershane programı girilmemiş.</h2>
          <p>Bir kez girmen yeter. Tekrar günlerini buna göre ayarlarız, değişince düzeltirsin.</p>
          <Dugme onClick={() => bildir('Dershane programı ekranı henüz hazır değil.')}>Programı gir</Dugme>
        </section>
      )}
      {yanitlar && <BaslangicYanitlari ad={b!.ogrenci.ad} {...yanitlar} islem={islem} karar={karar} bildir={bildir} />}
      {duzenlenir && <Hafta b={b} t={t} ac={ac} uygula={uygula} />}
    </KocDuzeni>
  );
}

function Hafta({ b, t, ac, uygula }: { b: ProgramBilgisi; t: ProgramTaslagi; ac: (a: Acik) => void; uygula: (y: ProgramTaslagi, m: string) => void }) {
  const ilk = ilkBosGun(b, t);
  const { verilen, yapilan } = b.son2Hafta;
  return (
    <>
      <div className="oneri">
        <strong>{b.gonderim ? `Programda ${t.gorevler.length} görev var` : `${onerilenSayi(b, t)} görev öneriliyor`}</strong>
        <p>{b.baslangic ? 'İlk hafta hafif başlar.' : verilen < b.ayar.enAzKayit ? 'Son 2 haftada yeterli kayıt yok, hafif başlanır.' : `Son 2 hafta: ${verilen} görevin ${sayiIyelik(yapilan)} yapıldı.`}</p>
        <p>Bu hafta en çok {tavan(b, t)} görev sığar.</p>
        {b.satirlar.map((s) => <p key={s}>{s}</p>)}
      </div>

      {bekleyenVar(b, t) && (
        <section className="oncelikli">
          <div className="ust"><span>Karar bekleyen 1 iş</span></div>
          <p>{b.bekleyen!.baslik}</p>
          <small>{b.bekleyen!.aciklama}</small>
          <div className="yan-yana">
            <Dugme
              bos
              onClick={() =>
                ilk === undefined
                  ? ac({ tur: 'karar' })
                  : uygula({ ...t, kararVerildi: true, gorevler: [...t.gorevler, { ...b.bekleyen!.gorev, gun: ilk }] }, `${b.bekleyen!.gorev.konu} ${gune(ilk)} kondu`)
              }
            >
              {ilk === undefined ? 'Gün seç' : `${gune(ilk, true)} koy`}
            </Dugme>
            <Dugme className="sessiz" onClick={() => ac({ tur: 'karar' })}>Başka karar</Dugme>
          </div>
        </section>
      )}

      <div className="yan-yana araclar">
        <Dugme bos onClick={() => ac({ tur: 'farkli' })}>Bu hafta farklı</Dugme>
        {!b.gonderim && <Dugme bos onClick={() => uygula({ ...t, gorevler: oneriKur(b, t) }, 'Öneri yenilendi. Elle değiştirdiklerin kaldı')}>Öneriyi yenile</Dugme>}
      </div>

      <div className="gunler">{GUNLER.map((ad, g) => <Gun key={ad} b={b} t={t} g={g} ac={ac} />)}</div>

      <section className="gerekce">
        <div className="iki-uc"><h2>Bu hafta neden böyle?</h2><Bag className="kucuk" onClick={() => ac({ tur: 'gerekce' })}>Düzenle</Bag></div>
        <p>{t.gerekce || otomatikGerekce(b, t)}</p>
        {t.gerekce && t.gerekceEski && <p className="dikkat">Haftayı değiştirdin. Açıklamayı kontrol et.</p>}
        <small>Öğrenci ve velisi görür.</small>
      </section>
    </>
  );
}

function Gun({ b, t, g, ac }: { b: ProgramBilgisi; t: ProgramTaslagi; g: number; ac: (a: Acik) => void }) {
  const liste = gundekiler(t, g);
  const n = liste.length;
  const enCok = sinir(b, t, g);
  const tatil = b.tatiller.includes(g);
  const gecti = g < b.ilkGun;
  const asti = n > enCok && liste.some((x) => !kilitli(b, x));
  const notu = tatil
    ? 'Resmî tatil'
    : [
        dersVar(b, t, g) ? `Ders: ${b.dersler[g].join(', ')}` : t.derssiz.includes(g) ? 'Bu hafta dershane yok' : '',
        t.ozel[g] === 'yogun' ? 'Yoğun gün' : t.ozel[g] === 'yok' ? 'Çalışamayacak' : '',
      ].filter(Boolean).join(' · ');
  const sayi =
    !n ? (g === t.dinlenme ? 'Dinlenme günü' : gecti ? 'Geçti' : tatil || !enCok ? 'Görev yok' : `0/${enCok} görev`)
    : gecti && !asti ? `${n} görev, geçti`
    : asti ? `${n}/${enCok} görev, fazla`
    : n > enCok ? `${n} görev, başlandı`
    : `${n}/${enCok} görev${n === enCok ? ', dolu' : ''}`;
  return (
    <section className={!n && (tatil || !enCok) ? 'gun sakin' : 'gun'}>
      <div className="iki-uc">
        <h2>{GUNLER[g]} <span className="soluk">{kisaTarih(gunEkle(b.hafta, g))}</span></h2>
        <span className={asti ? 'dikkat' : 'soluk'}>{sayi}</span>
      </div>
      {notu && <small>{notu}</small>}
      {liste.map((x) => (
        <button type="button" className="is" key={x.id} onClick={() => ac({ tur: 'gorev', id: x.id })}>
          <span>
            <strong>{x.ders}: {x.konu}</strong>
            {kaynakYazisi(b, x)}
            <small>{b.baslayan.includes(x.id) ? 'Bu göreve başlandı' : nedenYazisi(t, x)}</small>
          </span>
          <span>{dakika(b, x)} dk<br />{soruYazisi(x)}</span>
        </button>
      ))}
      {n < enCok && <Bag className="kucuk duz" aria-label={`${GUNLER[g]}, görev ekle`} onClick={() => ac({ tur: 'ekle', gun: g })}><span aria-hidden="true">+ </span>Görev ekle</Bag>}
    </section>
  );
}

function Gonderme({ b, t, p, islem, gonder, geriCek, sirada }: {
  b: ProgramBilgisi;
  t: ProgramTaslagi;
  p: ReturnType<typeof useProgram>;
  islem: ReturnType<typeof useIslem>;
  gonder: () => void;
  geriCek: () => void;
  sirada: () => void;
}) {
  const engel = gonderEngeli(b, t);
  const bos = GUNLER.filter((_, g) => !gundekiler(t, g).length).length;
  const ozet = `${t.gorevler.length} görev, ${bos} boş gün`;
  const zaman = b.gonderim && new Date(b.gonderim.zaman);
  const yazi =
    islem.uyari?.metin ??
    (p.kaydedilemedi && !p.cevrimdisi ? 'Son değişiklik kaydedilemedi, yeniden deneniyor.'
    : zaman ? `Gönderildi, ${kisaTarih(bugunTarihi(zaman))} ${saatYaz(zaman)}. ${ozet}.`
    : p.cevrimdisi ? 'Bağlanınca gönderebilirsin.'
    : engel || ozet);
  const dikkat = !!islem.uyari || p.kaydedilemedi || (!b.gonderim && !p.cevrimdisi && !!engel);
  return (
    <>
      <p role="status" className={dikkat ? 'dikkat' : 'soluk'}>{yazi}</p>
      {b.gonderim ? (
        <div className={b.gonderim.geriAlinir ? 'yan-yana' : ''}>
          {b.gonderim.geriAlinir && <Dugme bos kapali={islem.mesgul} onClick={geriCek}>Geri al</Dugme>}
          <Dugme kapali={islem.mesgul} onClick={sirada}>Sıradaki öğrenci</Dugme>
        </div>
      ) : (
        <Dugme bos={!!engel} kapali={p.cevrimdisi || islem.mesgul} onClick={() => !p.cevrimdisi && gonder()}>{islem.mesgul ? 'Gönderiliyor…' : `${yonelme(b.ogrenci.ad)} gönder`}</Dugme>
      )}
    </>
  );
}
