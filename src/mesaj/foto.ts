const EN_UZUN = 2000;

/** Fotoğrafı cihazda küçültür. Yeniden çizildiği için konum ve cihaz bilgisi de gider. null: bu cihaz açamadı. */
export async function fotoKucult(dosya: File): Promise<File | null> {
  try {
    const resim = await createImageBitmap(dosya);
    const oran = Math.min(1, EN_UZUN / Math.max(resim.width, resim.height));
    const tuval = document.createElement('canvas');
    tuval.width = Math.round(resim.width * oran);
    tuval.height = Math.round(resim.height * oran);
    const c = tuval.getContext('2d')!;
    // PNG'nin saydam yeri siyah çıkmasın.
    c.fillStyle = '#fff';
    c.fillRect(0, 0, tuval.width, tuval.height);
    c.drawImage(resim, 0, 0, tuval.width, tuval.height);
    resim.close();
    const b = await new Promise<Blob | null>((ver) => tuval.toBlob(ver, 'image/jpeg', 0.85));
    return b && new File([b], dosya.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return null;
  }
}
