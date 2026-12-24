import { useState } from 'react';
import { oturumKapat, type Oturum } from './oturum';
import { Bag, Dugme } from './parcalar';
import { Pencere } from './Pencere';

/** Kişinin kendi telefonunda yanlışlıkla çıkılmasın diye sorar. */
export function Cikis({ oturum, siz }: { oturum: Oturum; siz?: boolean }) {
  const [sor, setSor] = useState(false);
  return (
    <>
      <Bag className="kucuk duz" onClick={() => (oturum.cihaz === 'ortak' ? oturumKapat() : setSor(true))}>Çıkış yap</Bag>
      {sor && (
        <Pencere baslik="Çıkış yapılsın mı?" kapat={() => setSor(false)}>
          <p>Yeniden girerken {siz ? 'kullanıcı adınızı ve şifrenizi yazmanız' : 'kullanıcı adını ve şifreni yazman'} gerekir.</p>
          <Dugme onClick={oturumKapat}>Çıkış yap</Dugme>
          <Bag className="duz" onClick={() => setSor(false)}>Vazgeç</Bag>
        </Pencere>
      )}
    </>
  );
}
