import type { Ficha } from '@pulsefit/contracts';
import { useQuery } from '@tanstack/react-query';
import { api, ErroApi } from '../api/cliente';
import { banco } from './banco';

export interface FichasDoAluno {
  fichas: Ficha[];
  /** true = veio do aparelho (sem internet): pode estar desatualizada */
  doAparelho: boolean;
}

/** Troca as fichas guardadas desta pessoa pelas que acabaram de chegar da API */
async function guardarFichas(usuarioId: string, fichas: Ficha[]) {
  await banco.transaction('rw', banco.fichas, async () => {
    await banco.fichas.where('usuarioId').equals(usuarioId).delete();
    await banco.fichas.bulkPut(fichas.map((f) => ({ ...f, usuarioId })));
  });
}

async function fichasGuardadas(usuarioId: string): Promise<Ficha[]> {
  const guardadas = await banco.fichas.where('usuarioId').equals(usuarioId).sortBy('nome');
  return guardadas.map(({ usuarioId: _, ...ficha }) => ficha);
}

/**
 * 📋 As fichas do aluno, funcionando OFFLINE:
 * - com internet: busca na API e GUARDA uma cópia no aparelho
 * - sem internet ou API fora do ar (erro 5xx): mostra a cópia guardada
 * Se a API RESPONDEU recusando (ex.: 403), o erro aparece normalmente.
 */
export function useMinhasFichas(usuarioId: string) {
  return useQuery({
    queryKey: ['fichas', 'minhas', usuarioId],
    // 'always': roda mesmo offline (o padrão do TanStack Query seria ficar parado esperando internet)
    networkMode: 'always',
    queryFn: async (): Promise<FichasDoAluno> => {
      try {
        const fichas = await api<Ficha[]>('/fichas/minhas');
        await guardarFichas(usuarioId, fichas);
        return { fichas, doAparelho: false };
      } catch (erro) {
        if (erro instanceof ErroApi && erro.status < 500) throw erro;
        const guardadas = await fichasGuardadas(usuarioId);
        if (guardadas.length === 0) throw erro;
        return { fichas: guardadas, doAparelho: true };
      }
    },
  });
}
