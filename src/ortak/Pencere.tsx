import { useEffect, useRef, type ReactNode } from 'react';

/** Alttan açılan pencere. Telefonun geri tuşu da kapatır. */
export function Pencere({ ust, baslik, kapat, gonder, children }: { ust?: string; baslik: string; kapat: () => void; gonder?: () => void; children: ReactNode }) {
  const kutu = useRef<HTMLDialogElement>(null);
  const h2 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = kutu.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => h2.current?.focus(), [baslik]);
  return (
    <dialog
      ref={kutu}
      className="pencere"
      aria-labelledby="pencere-baslik"
      onCancel={(e) => { e.preventDefault(); kapat(); }}
      // Tarayıcı pencereyi kendisi kapatırsa ekran da bunu bilir.
      onClose={(e) => e.currentTarget.isConnected && kapat()}
    >
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder?.(); }}>
        {ust && <p className="soluk">{ust}</p>}
        <h2 id="pencere-baslik" ref={h2} tabIndex={-1}>{baslik}</h2>
        {children}
      </form>
    </dialog>
  );
}
