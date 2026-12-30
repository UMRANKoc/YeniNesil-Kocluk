import { useEffect } from 'react';
import { Bugun } from './bugun/Bugun';
import { Izinlerim } from './bugun/Izinlerim';
import { Bilgilendirme, Bilgilerim } from './giris/Bilgilerim';
import { DenemeSayfasi } from './deneme/DenemeSayfasi';
import { Davet } from './giris/Davet';
import { Giris } from './giris/Giris';
import { Haftam } from './hafta/Haftam';
import { Koc } from './koc/Koc';
import { Toplu } from './koc/Toplu';
import { Hatirlatmalar } from './hatirlatma/Hatirlatmalar';
import { Kamplar } from './kamp/Kamplar';
import { Kitaplar } from './kitap/Kitaplar';
import { Kitaplarim } from './kitap/Kitaplarim';
import { Program } from './program/Program';
import { ProgramListesi } from './program/ProgramListesi';
import { KocMesajlari, OgrenciMesajlari, VeliMesajlari } from './mesaj/Mesajlar';
import { MesajSaglayici } from './mesaj/MesajSaglayici';
import { KocRandevu } from './randevu/KocRandevu';
import { OgrenciRandevu } from './randevu/OgrenciRandevu';
import { VeliRandevu } from './randevu/VeliRandevu';
import { hatirlatmaEsitle } from './ortak/bildirim';
import { useOturum, type Oturum } from './ortak/oturum';
import { useYol, yerineGit } from './ortak/yol';
import { DENEME } from './servis';
import { Denemelerim } from './sinav/Denemelerim';
import { Karneler } from './sinav/Karneler';
import { Veli } from './veli/Veli';
import { VeliKapisi } from './veli/VeliHesap';
import { VeliSifre } from './giris/VeliSifre';
import { Ogretmen } from './yonetim/Ogretmen';
import { Yonetim } from './yonetim/Yonetim';
import { BilgiSil, Ziyaretci } from './yonetim/Ziyaretci';

export function App() {
  const yol = useYol();
  const oturum = useOturum();

  const davet = /^davet\/([\w-]+)$/.exec(yol)?.[1];
  if (davet) return <Davet key={davet} davet={davet} />;
  if (DENEME && yol === 'deneme') return <DenemeSayfasi />;
  // Giriş istemeyen sayfalar.
  const acikSayfa = /^(fiyat|ogretmen|bilgi-sil)\/(\w+)$/.exec(yol);
  if (acikSayfa?.[1] === 'ogretmen') return <Ogretmen key={yol} link={acikSayfa[2]} />;
  if (acikSayfa?.[1] === 'bilgi-sil') return <BilgiSil key={yol} kod={acikSayfa[2]} />;
  if (acikSayfa || yol === 'tanitim') return <Ziyaretci key={yol} link={acikSayfa?.[2]} />;
  if (yol === 'sifre-yenile') return <VeliSifre donus={() => yerineGit('')} />;
  const metin = /^bilgilendirme(\/ogrenci)?$/.exec(yol);
  if (metin) return <Bilgilendirme key={yol} ogrenci={!!metin[1]} />;
  if (!oturum) return <Giris />;
  if (oturum.rol === 'yonetici') return <Yonetim key={oturum.kullaniciAdi} oturum={oturum} yol={yol} />;
  const ekranlar = <Ekranlar yol={yol} oturum={oturum} />;
  return <MesajSaglayici key={oturum.kullaniciAdi} oturum={oturum}>{oturum.rol === 'veli' ? <VeliKapisi key={oturum.bitis} oturum={oturum} yol={yol}>{ekranlar}</VeliKapisi> : ekranlar}</MesajSaglayici>;
}

function Ekranlar({ yol, oturum }: { yol: string; oturum: Oturum }) {
  useEffect(() => void hatirlatmaEsitle(oturum).catch(() => {}), [oturum]);
  if ((oturum.rol === 'ogrenci' || oturum.rol === 'veli') && yol === 'hatirlatmalar') return <Hatirlatmalar oturum={oturum} />;
  if ((oturum.rol === 'ogrenci' || oturum.rol === 'veli') && yol === 'bilgilerim') return <Bilgilerim oturum={oturum} />;
  const mesajlar = /^mesajlar(?:\/([\w.-]+))?$/.exec(yol);
  if (mesajlar && oturum.rol === 'ogrenci') return <OgrenciMesajlari />;
  if (mesajlar && oturum.rol === 'veli') return <VeliMesajlari sayfa={mesajlar[1]} />;
  if (mesajlar) return <KocMesajlari oturum={oturum} sayfa={mesajlar[1]} />;
  if (oturum.rol === 'ogrenci' && yol === 'gorusme') return <OgrenciRandevu oturum={oturum} />;
  if (oturum.rol === 'veli' && yol === 'randevu') return <VeliRandevu oturum={oturum} />;
  if (oturum.rol === 'koc' && yol === 'randevular') return <KocRandevu oturum={oturum} />;
  // Öğrenci, velisinin gördüğü ekranı önizler.
  const velim = /^velim(\/denemeler)?$/.exec(yol);
  if (oturum.rol === 'ogrenci' && velim) return <Veli oturum={oturum} denemeler={!!velim[1]} />;
  if (oturum.rol === 'ogrenci' && (yol === 'haftam' || yol === 'haftam/gelecek')) return <Haftam key={yol} oturum={oturum} gelecek={yol !== 'haftam'} />;
  const kitaplarim = /^kitaplarim(?:\/([\w-]+))?$/.exec(yol);
  if (oturum.rol === 'ogrenci' && kitaplarim) return <Kitaplarim key={oturum.kullaniciAdi} oturum={oturum} sayfa={kitaplarim[1]} />;
  const denemelerim = /^denemelerim(?:\/([\w-]+)(?:\/(\w+))?)?$/.exec(yol);
  if (oturum.rol === 'ogrenci' && denemelerim) return <Denemelerim key={oturum.kullaniciAdi} oturum={oturum} sayfa={denemelerim[1]} alt={denemelerim[2]} />;
  if (oturum.rol === 'ogrenci' && yol === 'izinlerim') return <Izinlerim oturum={oturum} />;
  if (oturum.rol === 'ogrenci') return <Bugun key={oturum.kullaniciAdi} oturum={oturum} yoklamada={yol === 'yoklama'} />;
  const ogrenci = /^program\/([\w.-]+)$/.exec(yol)?.[1];
  if (oturum.rol === 'koc' && ogrenci) return <Program key={ogrenci} oturum={oturum} ogrenci={ogrenci} />;
  if (oturum.rol === 'koc' && yol === 'program') return <ProgramListesi oturum={oturum} />;
  const kamplar = /^kamplar(?:\/([\w-]+))?$/.exec(yol);
  if (oturum.rol === 'koc' && kamplar) return <Kamplar oturum={oturum} sayfa={kamplar[1]} />;
  const kitaplar = /^kitaplar(?:\/([\w.-]+))?$/.exec(yol);
  if (oturum.rol === 'koc' && kitaplar) return <Kitaplar oturum={oturum} sayfa={kitaplar[1]} />;
  if (oturum.rol === 'koc' && yol === 'toplu') return <Toplu key={oturum.kullaniciAdi} oturum={oturum} />;
  if (oturum.rol === 'koc' && yol === 'karneler') return <Karneler oturum={oturum} />;
  if (oturum.rol === 'koc') return <Koc key={oturum.kullaniciAdi} oturum={oturum} />;
  return <Veli key={oturum.kullaniciAdi} oturum={oturum} denemeler={yol === 'denemeler'} />;
}
