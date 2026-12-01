import QrScanner from 'qr-scanner';
import { useEffect, useRef, useState } from 'react';

/** Depois de ler um QR, ignora o MESMO QR por este tempo (a câmera lê várias vezes por segundo) */
const PAUSA_ENTRE_LEITURAS_MS = 3000;

/**
 * 📷 LEITOR DE QR PELA CÂMERA.
 *
 * Liga a câmera (a traseira, no celular), procura QR Codes e chama `aoLer(texto)` quando acha um.
 * A leitura roda num "worker" (um processo separado), então a tela não trava.
 * Ao sair da tela, desliga a câmera.
 *
 * Uso: <LeitorQr aoLer={(texto) => registrarCheckin(texto)} />
 */
export function LeitorQr({
  aoLer,
  pausado = false,
}: {
  aoLer: (texto: string) => void;
  pausado?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState<string | null>(null);

  // guarda a função mais recente sem precisar religar a câmera quando ela muda
  const aoLerRef = useRef(aoLer);
  aoLerRef.current = aoLer;
  const pausadoRef = useRef(pausado);
  pausadoRef.current = pausado;

  useEffect(() => {
    if (!video.current) return;
    let ultimo = { texto: '', quando: 0 };

    const leitor = new QrScanner(
      video.current,
      (resultado) => {
        const agora = Date.now();
        const repetido =
          resultado.data === ultimo.texto && agora - ultimo.quando < PAUSA_ENTRE_LEITURAS_MS;
        if (repetido || pausadoRef.current) return;
        ultimo = { texto: resultado.data, quando: agora };
        aoLerRef.current(resultado.data);
      },
      { preferredCamera: 'environment', highlightScanRegion: true, returnDetailedScanResult: true },
    );

    leitor.start().catch(() => {
      setErro(
        'Não foi possível abrir a câmera. Confira se o navegador tem permissão, ou cole o código abaixo.',
      );
    });

    return () => leitor.destroy(); // desliga a câmera ao sair da tela
  }, []);

  return (
    <div className="grid gap-2">
      <video
        ref={video}
        muted
        playsInline
        aria-label="Câmera para ler o QR do aluno"
        className="aspect-square w-full rounded-2xl bg-black object-cover"
      />
      {erro && (
        <p role="alert" className="rounded-lg bg-amber-950 px-3 py-2 text-sm text-amber-200">
          {erro}
        </p>
      )}
    </div>
  );
}
