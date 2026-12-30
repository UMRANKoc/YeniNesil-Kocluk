import { useState } from 'react';
import { HaftaKarti, IlkHafta } from '../hafta/Haftam';
import { useHafta } from '../hafta/useHafta';
import { Cikis } from '../ortak/Cikis';
import { useMesajlar } from '../mesaj/MesajSaglayici';
import { YoklamaEkrani, YoklamaKarti } from '../yoklama/Yoklama';
import { useYoklama } from '../yoklama/useYoklama';
import { oturumKapat, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, Ekran, Kutu, useBildirim } from '../ortak/parcalar';
import { saatte } from '../ortak/metin';
import { bugunTarihi, uzunTarih } from '../ortak/tarih';
import { OgrenciMenusu } from '../ortak/OgrenciMenusu';
import { useGunluk, type Kaynak } from '../ortak/useGunluk';
import { git } from '../ortak/yol';
import { DENEME, servis, type BugunVerisi, type Gorev, type Isaret, type Isaretler, type Program } from '../servis';
import { denemeAyari } from '../servis/deneme';
import { durumYazisi, engel, ENGEL_YAZISI, gunSonu, gunuOzetle, sonucEksik } from './mantik';
import { OlmadiPenceresi, SonucPenceresi, VideoPenceresi } from './Pencereler';

const KAYNAK: Kaynak<BugunVerisi, Isaret> = { getir: servis.bugunuGetir, gonder: servis.isaretGonder };

const BILGI = {
  dinlenme: ['Bugün dinlenme günün.', 'Görev yok.'],
  programYok: ['Programın henüz hazır değil.', 'Koçuna haber verdik.'],
  hata: ['Görevlerini şu\u00a0an açamadık.', 'İşaretlediklerin duruyor.'],
};

const DENEME_ISI = {
  okundu: ['Karnen okundu.', 'Sayılara bir kez bak, kaydet.', 'Kontrol et'],
  geldi: ['Karnen geldi.', 'Koçun yükledi.', 'Karneme bak'],
  istendi: ['Koçun karneni istiyor.', 'Kurumun dosyasında seninki okunamadı.', 'Karnemi yükle'],
  konular: ['Yeni denemen', 'Konuların seçilmeyi bekliyor.', 'Konuları seç'],
};

const RANDEVU_HABERI = {
  davet: ['Koçun seninle görüşmek istiyor', 'Uyuyorsa saatini onayla.', 'Bak'],
  veli: ['Velin randevu aldı', 'Sen de katılıyorsun.', 'Bak'],
  iptal: ['Koçun görüşmeyi yapamıyor', 'Yerine başka saat seçebilirsin.', 'Saat seç'],
  olmadi: ['Görüşemediniz', 'Yeni bir saatte buluşalım.', 'Saat seç'],
};

/** yoklamada: dört soru açık. Aynı bileşende durur ki gönderilmemiş yanıt kaybolmasın. */
export function Bugun({ oturum, yoklamada }: { oturum: Oturum; yoklamada?: boolean }) {
  const b = useGunluk(oturum, KAYNAK);
  const [bildirim, bildir] = useBildirim();
  const { veri } = b;
  const mesajlar = useMesajlar();
  const hafta = useHafta(oturum);
  const yoklama = useYoklama(oturum, veri, b.yenile);

  if (b.hal === 'hazir' && veri?.durum === 'ilkHafta') return <IlkHafta oturum={oturum} />;
  if (b.hal === 'hazir' && veri?.durum === 'onayBekliyor') return <OnayBekliyor oturum={oturum} yenile={b.yenile} />;

  if (yoklamada && veri && yoklama.durum && yoklama.durum !== 'okundu' && !veri.kocIzinli) return <YoklamaEkrani defter={yoklama} bildir={bildir} bildirim={bildirim} />;

  const bilgi = b.hal === 'hata' ? 'hata' : b.hal === 'hazir' && (veri?.durum === 'dinlenme' || veri?.durum === 'programYok') ? veri.durum : null;
  const program = b.hal === 'hazir' && veri?.durum === 'hazir' ? veri.program : undefined;

  return (
    <div className="sayfa bugun menulu">
      <header>
        <h1>Bugün<span>{uzunTarih(veri?.tarih ?? bugunTarihi())}</span></h1>
        <button type="button" className="mesajlar" onClick={() => git('mesajlar')}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4z" /></svg>
          {mesajlar.yeni ? 'Yeni mesaj' : 'Mesajlar'}
          {mesajlar.yeni && <i aria-hidden="true" />}
        </button>
      </header>

      <main>
        {b.cevrimdisi && program && <p className="uyari">İnternet yok. İşaretlemeye devam et, bağlanınca göndeririz.</p>}

        {/* Görüşme her hâlde görünür, saati kaçmasın. */}
        {veri?.gorusme && (
          <section className="gorusme">
            <div><strong>Koçunla görüşme</strong><span className="soluk">Bugün {veri.gorusme.saat}</span></div>
            <Dugme bos onClick={() => git('gorusme')}>{veri.gorusme.goruntulu ? 'Görüşmeye katıl' : 'Bak'}</Dugme>
          </section>
        )}

        {veri?.randevuHaberi && (
          <section className="gorusme">
            <div><strong>{RANDEVU_HABERI[veri.randevuHaberi][0]}</strong><span className="soluk">{RANDEVU_HABERI[veri.randevuHaberi][1]}</span></div>
            <Dugme bos onClick={() => git('gorusme')}>{RANDEVU_HABERI[veri.randevuHaberi][2]}</Dugme>
          </section>
        )}

        {veri?.ozetHazir && (
          <section className="gorusme">
            <div><strong>Haftalık özetin hazır</strong><span className="soluk">Velin {saatte(veri.ozetHazir)} görecek.</span></div>
            <Dugme bos onClick={() => git('velim')}>Bak</Dugme>
          </section>
        )}

        {veri?.deneme && (
          <section className="gorusme">
            <div><strong>{DENEME_ISI[veri.deneme][0]}</strong><span className="soluk">{DENEME_ISI[veri.deneme][1]}</span></div>
            <Dugme bos onClick={() => git('denemelerim')}>{DENEME_ISI[veri.deneme][2]}</Dugme>
          </section>
        )}

        {b.hal === 'hazir' && <HaftaKarti d={hafta} />}

        {bilgi && (
          <section className="bilgi">
            <h2>{BILGI[bilgi][0]}</h2>
            <p>{BILGI[bilgi][1]}</p>
            {bilgi === 'hata' && <Dugme onClick={b.yenile}>Yeniden dene</Dugme>}
          </section>
        )}

        {b.hal === 'yukleniyor' && (
          <>
            <p role="status" className="satir"><strong>Görevlerin geliyor…</strong></p>
            <div aria-hidden="true" className="iskelet kart" />
            <div aria-hidden="true" className="iskelet" />
            <div aria-hidden="true" className="iskelet" />
          </>
        )}

        {program && <Gorevler yoklama={!veri!.kocIzinli && yoklama.durum === 'acik' && !yoklama.sonra} veri={veri!} program={program} isaretler={b.isaretler} gonderilmedi={b.gonderilmedi} cevrimdisi={b.cevrimdisi} isaretle={b.isaretle} bildir={bildir} kitapSor={(g) => !!g.kitapSor && !hafta.veri?.kitapYok.includes(g.ders)} kitapYok={(ders) => { hafta.yaz({ tur: 'kitapYok', ders }); bildir('Tamam. Şimdi kitap alma, koçun bakacak.'); }} />}

        {b.hal === 'hazir' && veri && <YoklamaKarti defter={yoklama} veri={veri} bildir={bildir} />}

        <div className="dip-baglar">
          <Bag className="kucuk duz" onClick={() => git('gorusme')}>Görüşmelerim</Bag>
          <Bag className="kucuk duz" onClick={() => git('velim')}>Velim ne görüyor?</Bag>
          {veri?.kendiIzni && <Bag className="kucuk duz" onClick={() => git('izinlerim')}>İzinlerim</Bag>}
          <Bag className="kucuk duz" onClick={() => git('hatirlatmalar')}>Hatırlatmalar</Bag>
          <Bag className="kucuk duz" onClick={() => git('bilgilerim')}>Bilgilerim</Bag>
          <Cikis oturum={oturum} />
        </div>
      </main>

      <OgrenciMenusu bolum="Bugün" />
      {bildirim}
    </div>
  );
}

type Acik = { tur: 'sonuc' | 'video' | 'olmadi'; gorev: Gorev; sonradan: boolean };

function Gorevler({ yoklama, veri, program, isaretler, gonderilmedi, cevrimdisi, isaretle, bildir, kitapSor, kitapYok }: {
  /** Yanıtlanmamış yoklama kartı aşağıda. */
  yoklama: boolean;
  veri: BugunVerisi;
  program: Program;
  isaretler: Isaretler;
  gonderilmedi: (id: string) => boolean;
  cevrimdisi: boolean;
  isaretle: (id: string, i: Isaret | null) => void;
  bildir: (m: string) => void;
  kitapSor: (g: Gorev) => boolean;
  kitapYok: (ders: string) => void;
}) {
  const [one, setOne] = useState<string | null>(null);
  const [acik, setAcik] = useState<Acik | null>(null);
  const [videoAcildi, setVideoAcildi] = useState(false);

  const ozet = gunuOzetle(program.gorevler, isaretler, one);
  const { simdi: g } = ozet;
  const son = gunSonu(ozet, yoklama, veri.gorusme?.saat);
  const video = g?.tur === 'video';

  function bitirdim(gorev: Gorev) {
    // Tek dokunuşla kaydolur, soru sonra gelir.
    isaretle(gorev.id, { durum: 'yapildi' });
    if (gorev.tur !== 'not') setAcik({ tur: gorev.tur === 'test' ? 'sonuc' : 'video', gorev, sonradan: false });
  }

  const pencere = acik && {
    gorev: acik.gorev,
    isaret: isaretler[acik.gorev.id] ?? { durum: 'yapildi' as const },
    sonradan: acik.sonradan,
    kapat: () => setAcik(null),
    kaydet: (i: Isaret) => {
      isaretle(acik.gorev.id, i);
      setAcik(null);
      if (i.takildi) bildir((cevrimdisi ? 'Bağlanınca koçuna haber vereceğiz.' : 'Koçuna haber verdik.') + ' Sıradaki göreve geçebilirsin.');
    },
    geriAl: () => {
      isaretle(acik.gorev.id, null);
      setAcik(null);
    },
  };

  return (
    <>
      <p className="satir">{program.satir[0]} <strong>{program.satir[1]}</strong></p>

      {g ? (
        <section className="simdi">
          <div className="ust"><span>Şimdi bunu yap</span><span>yaklaşık {g.sure} dk</span></div>
          <div>
            <h2>{g.ders}</h2>
            <p className="gorev">{g.gorev}</p>
            <p className="kaynak">{g.kaynak}</p>
            <p className="neden">{g.devir && 'Devredildi. '}{g.neden}</p>
          </div>
          {video && (
            <Dugme bos onClick={() => { setVideoAcildi(true); if (g.baglanti) window.open(g.baglanti, '_blank', 'noopener'); else bildir('Deneme sürümünde video yok.'); }}>{videoAcildi ? 'Devam et' : 'Videoyu aç'}</Dugme>
          )}
          <div className="iki">
            <Dugme bos={!video} onClick={() => bitirdim(g)}>Bitirdim</Dugme>
            <Dugme className="sessiz" onClick={() => setAcik({ tur: 'olmadi', gorev: g, sonradan: false })}>Olmadı</Dugme>
          </div>
          {kitapSor(g) && (
            <div className="kitap-sor">
              <span>Bu dersten kitabın var mı?</span>
              <Bag onClick={() => git('kitaplarim')}>Kitabımı seç</Bag>
              <Bag onClick={() => kitapYok(g.ders)}>Yok</Bag>
            </div>
          )}
          {program.dershane && <Bag onClick={() => isaretle(g.id, { durum: 'yapildi', dershane: true })}>Dershanede yaptım</Bag>}
        </section>
      ) : (
        <section className="buyuk"><h2>{son.baslik}</h2><p>{son.metin}</p></section>
      )}

      {ozet.sonra.length > 0 && (
        <section className="liste">
          <h2>Sonra</h2>
          {ozet.sonra.map((s) => {
            const e = engel(s, isaretler);
            return (
              <button type="button" className="sonra" key={s.id} aria-disabled={!!e || undefined} onClick={() => !e && setOne(s.id)}>
                <span><strong>{s.ders}: {s.kisa}</strong><span className="soluk">{e ? ENGEL_YAZISI[e] : `yaklaşık ${s.sure} dk${s.devir ? ' · Devredildi' : ''}`}</span></span>
                {!e && <span className="one">Öne al</span>}
              </button>
            );
          })}
        </section>
      )}

      {ozet.kocta.length > 0 && (
        <section className="liste">
          <h2>Koçunda</h2>
          {ozet.kocta.map((s) => <div className="biten" key={s.id}><strong>{s.ders}: {s.kisa}</strong><span>Koçun yanıt verince açılacak.</span></div>)}
        </section>
      )}

      {ozet.isaretli.length > 0 && (
        <section className="liste">
          <h2>İşaretlediklerin</h2>
          {ozet.isaretli.map((s) => {
            const i = isaretler[s.id];
            const videoSorusu = s.tur === 'video' && i.durum === 'yapildi' && !i.anladi && !i.takildi;
            return (
              <div className="biten" key={s.id}>
                <strong>{s.ders}: {s.kisa}</strong>
                <span>{durumYazisi(s, i, gonderilmedi(s.id))}</span>
                <div>
                  {s.tur === 'test' && i.durum === 'yapildi' && <Bag className="kucuk" onClick={() => setAcik({ tur: 'sonuc', gorev: s, sonradan: true })}>{sonucEksik(s, i) ? 'Sonucu gir' : 'Sonucu düzelt'}</Bag>}
                  {videoSorusu && <Bag className="kucuk" onClick={() => setAcik({ tur: 'video', gorev: s, sonradan: true })}>Yanıtla</Bag>}
                  <Bag className="kucuk duz" onClick={() => isaretle(s.id, null)}>Geri al</Bag>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <p role="status" className="soluk">{ozet.sayac}</p>

      {pencere && acik.tur === 'sonuc' && <SonucPenceresi {...pencere} />}
      {pencere && acik.tur === 'video' && <VideoPenceresi {...pencere} />}
      {pencere && acik.tur === 'olmadi' && <OlmadiPenceresi {...pencere} dershane={program.dershane} />}
    </>
  );
}

function OnayBekliyor({ oturum, yenile }: { oturum: Oturum; yenile: () => Promise<void> }) {
  return (
    <Ekran baslik="Bugün" metin="Koçun hesabını onaylayınca görevlerin burada görünecek. Şimdilik bekleyebilirsin.">
      <Kutu baslik="Neden bekliyorum?">Koçun, hesabı açanın sen olduğunu bir kez onaylar. Böylece hesabı senin açtığından emin oluruz.</Kutu>
      <div className="dugmeler">
        {DENEME && <Dugme bos onClick={() => { denemeAyari.kocOnayla(oturum.kullaniciAdi); void yenile(); }}>Deneme: koç onayladı say</Dugme>}
        <Bag onClick={oturumKapat}>Çıkış yap</Bag>
      </div>
    </Ekran>
  );
}
