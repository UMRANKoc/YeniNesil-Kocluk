import { useEffect, useState } from 'react';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, Ekran, useIslem } from '../ortak/parcalar';
import { git } from '../ortak/yol';
import { servis, type KendiIzinleri, type KendiIzinIsi } from '../servis';

/** 18 yaşını dolduran öğrenci kendi izinlerini verir ve geri alır. */
export function Izinlerim({ oturum }: { oturum: Oturum }) {
  const [v, setV] = useState<KendiIzinleri | null>();
  const is = useIslem();
  const oku = () => is.calistir(() => servis.kendiIzinleri(oturum), setV);
  useEffect(() => void oku(), []);
  const yaz = (x: KendiIzinIsi) => void is.calistir(() => servis.kendiIzniYaz(oturum, x), setV);
  const geri = () => git('');

  if (v === undefined) return <Ekran baslik="İzinlerim" geri={geri} uyari={is.uyari}>{is.tekrar ? <Dugme onClick={oku}>Yeniden dene</Dugme> : <p>Açılıyor…</p>}</Ekran>;
  if (!v) return <Ekran key="veli" baslik="İzinlerim" geri={geri}><p>Senin izinlerini velin veriyor.</p></Ekran>;
  return (
    <Ekran key="liste" baslik="İzinlerim" metin="18 yaşını doldurduğun için bunlara sen karar verirsin." geri={geri} uyari={is.uyari}>
      <section className="izin" aria-label="Haftalık yoklama">
        <h2>Haftalık yoklama</h2>
        <p>{v.yoklama ? 'İznin var.' : 'İznin yok, sana sorulmaz.'} Haftada bir uykunu, stresini, odağını ve isteğini 1 ile 10 arasında yazarsın. Yanıtlarını yalnız koçun okur, velin görmez. İstemediğin soruyu boş bırakabilirsin.</p>
        {v.yoklama ? <Bag onClick={() => yaz({ tur: 'yoklama', ver: false })}>İznimi geri al</Bag>
          : v.yoklamaHazir ? <Dugme bos kapali={is.mesgul} onClick={() => yaz({ tur: 'yoklama', ver: true })}>İzin ver</Dugme> : <p>İzin metni hazırlanıyor.</p>}
      </section>
      {v.veliler.map((x) => (
        <section key={x.id} className="izin" aria-label={x.ad}>
          <h2>Velin: {x.ad}</h2>
          <p>{x.gorur ? 'Haftalık özetini ve denemelerini görüyor.' : 'Özetini ve denemelerini görmüyor.'}</p>
          {x.gorur ? <Bag onClick={() => yaz({ tur: 'veli', veli: x.id, ver: false })}>Görmesin</Bag> : <Dugme bos kapali={is.mesgul} onClick={() => yaz({ tur: 'veli', veli: x.id, ver: true })}>Görsün</Dugme>}
        </section>
      ))}
    </Ekran>
  );
}
