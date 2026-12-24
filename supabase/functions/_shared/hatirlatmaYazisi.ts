// Kilit ekranında görünen yazılar. Ad, ders, konu ve mesaj metni yazılmaz: telefonu başkası da görebilir.
// Ayar ekranındaki örnekler de buradan gelir.

export type HatirlatmaTuru = 'gorev' | 'gorusme' | 'yer' | 'mesaj' | 'ozet';

/** yol: dokununca açılan ekran. */
export function hatirlatmaYazisi(tur: HatirlatmaTuru, rol: 'ogrenci' | 'veli', saat = '18.20'): { metin: string; yol: string } {
  const siz = rol === 'veli';
  const gorusme = siz ? 'randevu' : 'gorusme';
  switch (tur) {
    case 'gorev': return { metin: 'Bugünkü görevlerin seni bekliyor.', yol: '' };
    case 'gorusme': return { metin: `Bugün ${saat} için ${siz ? 'görüşmeniz' : 'görüşmen'} var.`, yol: gorusme };
    case 'yer': return { metin: 'Görüşme için yer açıldı. İlk alan alır.', yol: gorusme };
    case 'mesaj': return { metin: siz ? 'Yeni mesajınız var.' : 'Yeni mesajın var.', yol: 'mesajlar' };
    case 'ozet': return { metin: 'Haftalık özet hazır.', yol: '' };
  }
}
