import { useEffect, useState } from 'react';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, Ekran, useIslem } from '../ortak/parcalar';
import { kisaTarih, uzunTarih } from '../ortak/tarih';
import { git } from '../ortak/yol';
import { servis, type Metin, type MetinTuru, type VeriTalebi, type VeriTaleplerim } from '../servis';

/** m: undefined okunuyor, null yayında değil. */
export function useMetin(tur: MetinTuru, siz: boolean) {
  const [m, setM] = useState<Metin | null>();
  const is = useIslem(siz);
  const oku = () => void is.calistir(() => servis.metinOku(tur), setM);
  useEffect(oku, [tur]);
  return { m, is, oku };
}

export function MetinGovdesi({ m, gunsuz }: { m: Metin; gunsuz?: boolean }) {
  const parcalar: { tur: 'h' | 'p' | 'l'; satirlar: string[] }[] = [];
  for (const s of m.govde.split('\n').filter((x) => x.trim())) {
    const son = parcalar.at(-1);
    if (s.startsWith('- ') && son?.tur === 'l') son.satirlar.push(s.slice(2));
    else parcalar.push(s.startsWith('## ') ? { tur: 'h', satirlar: [s.slice(3)] } : s.startsWith('- ') ? { tur: 'l', satirlar: [s.slice(2)] } : { tur: 'p', satirlar: [s] });
  }
  return (
    <div className="metin">
      {parcalar.map((p, i) => (p.tur === 'h' ? <h2 key={i}>{p.satirlar[0]}</h2> : p.tur === 'p' ? <p key={i}>{p.satirlar[0]}</p> : <ul key={i}>{p.satirlar.map((s) => <li key={s}>{s}</li>)}</ul>))}
      {!gunsuz && <p className="not">Yayın tarihi: {uzunTarih(m.gun)} {m.gun.slice(0, 4)}</p>}
    </div>
  );
}

/** Girişten önce de açılır. */
export function Bilgilendirme({ ogrenci }: { ogrenci: boolean }) {
  const { m, is, oku } = useMetin(ogrenci ? 'aydinlatma_ogrenci' : 'aydinlatma', !ogrenci);
  return (
    <Ekran baslik={ogrenci ? 'Bilgilerini nasıl kullanıyoruz?' : 'Bilgilerinizi nasıl kullanıyoruz?'} geri={() => (history.length > 1 ? history.back() : git(''))} uyari={is.uyari}>
      {is.tekrar && <Dugme onClick={oku}>Yeniden dene</Dugme>}
      {m === undefined ? !is.tekrar && <p>Açılıyor…</p> : m ? <MetinGovdesi m={m} /> : <p>Metin daha yayınlanmadı.</p>}
    </Ekran>
  );
}

const AD: Record<VeriTalebi['tur'], string> = { indirme: 'Bilgi isteği', silme: 'Silme isteği' };

/** Veli ve öğrenci bilgisini ister ya da sildirir. İsteği yönetici yanıtlar. */
export function Bilgilerim({ oturum }: { oturum: Oturum }) {
  const siz = oturum.rol === 'veli';
  const [v, setV] = useState<VeriTaleplerim>();
  const [sil, setSil] = useState<{ id: string; ad: string }>();
  const is = useIslem(siz);
  const oku = () => is.calistir(() => servis.veriTaleplerim(oturum), setV);
  useEffect(() => void oku(), []);
  const iste = (kisi: string, tur: VeriTalebi['tur']) => void is.calistir(() => servis.veriIste(oturum, kisi, tur), (x) => { setV(x); setSil(undefined); });
  const geri = () => git(siz ? 'hesabim' : '');
  const baslik = siz ? 'Bilgilerimiz' : 'Bilgilerim';

  if (!v) return <Ekran baslik={baslik} geri={geri} uyari={is.uyari}>{is.tekrar ? <Dugme onClick={oku}>{siz ? 'Yeniden deneyin' : 'Yeniden dene'}</Dugme> : <p>Açılıyor…</p>}</Ekran>;
  if (sil)
    return (
      <Ekran key="sil" baslik={siz ? `${sil.ad}: bilgiler silinsin mi?` : 'Bilgilerin silinsin mi?'} uyari={is.uyari}>
        <p>Program, denemeler, yazışmalar ve hesap silinir, geri gelmez. {siz ? 'Silmeden önce kurumunuz sizi arayıp doğrular.' : 'Silmeden önce kurumun velini arayıp doğrular.'}</p>
        <div className="dugmeler">
          <Dugme kapali={is.mesgul} onClick={() => iste(sil.id, 'silme')}>{siz ? 'Evet, silinmesini istiyorum' : 'Evet, silinsin'}</Dugme>
          <Dugme bos onClick={() => { is.temizle(); setSil(undefined); }}>Vazgeç</Dugme>
        </div>
      </Ekran>
    );
  return (
    <Ekran key="liste" baslik={baslik} geri={geri} uyari={is.uyari}>
      <Bag onClick={() => git(siz ? 'bilgilendirme' : 'bilgilendirme/ogrenci')}>Neyi, neden tutuyoruz?</Bag>
      {v.kisitli && <p>Kurumunuz sizi arayınca buradan istek gönderebilirsiniz.</p>}
      {v.kisiler.map((k) => {
        const l = v.talepler.filter((t) => t.kisi === k.id);
        const acik = (tur: VeriTalebi['tur']) => l.some((t) => t.tur === tur && !t.bitti);
        return (
          <section key={k.id} className="izin" aria-label={k.ad}>
            <h2>{siz ? k.ad : 'İstek gönder'}</h2>
            <p>{siz ? 'Tuttuğumuz bilgileri isteyebilir ya da silinmesini isteyebilirsiniz.' : 'Tuttuğumuz bilgileri isteyebilir ya da silinmesini isteyebilirsin.'} En geç 30 gün içinde yanıt verilir.</p>
            {l.map((t) => <p key={t.id}><strong>{AD[t.tur]}:</strong> {t.bitti ? `${kisaTarih(t.bitti)} günü yanıtlandı.` : `${kisaTarih(t.gun)} günü gönderildi, en geç ${kisaTarih(t.son)} günü yanıtlanır.`}</p>)}
            {!v.kisitli && !acik('indirme') && <Dugme bos kapali={is.mesgul} onClick={() => iste(k.id, 'indirme')}>{siz ? 'Bilgilerini isteyin' : 'Bilgilerimi iste'}</Dugme>}
            {!v.kisitli && !acik('silme') && <Bag onClick={() => { is.temizle(); setSil(k); }}>{siz ? 'Silinmesini isteyin' : 'Bilgilerimin silinmesini iste'}</Bag>}
          </section>
        );
      })}
    </Ekran>
  );
}
