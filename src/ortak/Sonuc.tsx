/** Doğru ve yanlış yazılır, boşu site bulur. Yorum ve net yazmaz. */
export interface Yazilan { dogru: string; yanlis: string }

export const sayiYaz = (v: string, hane = 3) => v.replace(/\D/g, '').slice(0, hane);

/** eksik: neyin yazılması gerektiği. Sayılar tutuyorsa boş sayısı da döner. */
export function sonucHesapla(soru: number, { dogru, yanlis }: Yazilan) {
  const bos = soru - Number(dogru) - Number(yanlis);
  if (bos < 0) return { hata: `Toplam ${soru} soruyu geçiyor. Sayıları kontrol et.` };
  if (!dogru) return { hata: 'Doğru sayısını yaz. Hiç yoksa 0 yaz.' };
  if (!yanlis) return { hata: 'Yanlış sayısını yaz. Hiç yoksa 0 yaz.' };
  return { sonuc: { dogru: Number(dogru), yanlis: Number(yanlis), bos } };
}

export function SayiAlani({ ad, deger, yaz }: { ad: string; deger: string; yaz: (v: string) => void }) {
  return (
    <label>
      {ad}
      <input type="text" inputMode="numeric" autoComplete="off" value={deger} onChange={(e) => yaz(sayiYaz(e.target.value))} />
    </label>
  );
}

/** Kitaplarım ve Bugün aynı iki kutuyu kullanır. */
export function SonucAlanlari({ soru, deger, yaz, uyari }: { soru: number; deger: Yazilan; yaz: (y: Yazilan) => void; uyari?: string }) {
  const { sonuc } = sonucHesapla(soru, deger);
  const not = uyari || (sonuc && `Boş: ${sonuc.bos}`);
  return (
    <>
      <div className="sayi">
        <SayiAlani ad="Doğru" deger={deger.dogru} yaz={(dogru) => yaz({ ...deger, dogru })} />
        <SayiAlani ad="Yanlış" deger={deger.yanlis} yaz={(yanlis) => yaz({ ...deger, yanlis })} />
      </div>
      <p role="status" className={uyari ? 'dikkat' : 'not'} hidden={!not}>{not}</p>
    </>
  );
}
