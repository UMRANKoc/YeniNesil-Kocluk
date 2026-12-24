import { useState } from 'react';
import { useMesajlar } from '../mesaj/MesajSaglayici';
import { oturumKapat, type Oturum } from './oturum';
import { Bag, Dugme } from './parcalar';
import { Pencere } from './Pencere';

/** Kişinin kendi telefonunda yanlışlıkla çıkılmasın diye sorar. */
export function Cikis({ oturum, siz }: { oturum: Oturum; siz?: boolean }) {
  const [sor, setSor] = useState(false);
  const { yarim, kuyruk } = useMesajlar();
  // Ortak cihazda gitmemiş mesaj da kalmaz.
  const gitmeyen = oturum.cihaz === 'ortak' && kuyruk.some((is) => is.tur !== 'oku');
  return (
    <>
      <Bag className="kucuk duz" onClick={() => (oturum.cihaz === 'ortak' && !yarim && !gitmeyen ? oturumKapat() : setSor(true))}>Çıkış yap</Bag>
      {sor && (
        <Pencere baslik="Çıkış yapılsın mı?" kapat={() => setSor(false)}>
          {yarim && <p className="dikkat">Yarım {siz ? 'yazınız' : 'yazın'} silinecek.</p>}
          {gitmeyen && <p className="dikkat">Bekleyen {siz ? 'mesajınız' : 'mesajın'} gitmeyecek.</p>}
          <p>Yeniden girerken {siz ? 'kullanıcı adınızı ve şifrenizi yazmanız' : 'kullanıcı adını ve şifreni yazman'} gerekir.</p>
          <Dugme onClick={oturumKapat}>Çıkış yap</Dugme>
          <Bag className="duz" onClick={() => setSor(false)}>Vazgeç</Bag>
        </Pencere>
      )}
    </>
  );
}
