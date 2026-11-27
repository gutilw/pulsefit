/**
 * Regra pura de negócio: quantas vagas ainda restam numa aula.
 * "Pura" = não acessa banco, rede nem relógio. Só recebe dados e devolve resultado.
 */
export function vagasRestantes(capacidade: number, reservasConfirmadas: number): number {
  if (!Number.isInteger(capacidade) || capacidade < 0) {
    throw new RangeError('capacidade deve ser um inteiro >= 0');
  }
  if (!Number.isInteger(reservasConfirmadas) || reservasConfirmadas < 0) {
    throw new RangeError('reservasConfirmadas deve ser um inteiro >= 0');
  }
  return Math.max(capacidade - reservasConfirmadas, 0);
}

export function aulaLotada(capacidade: number, reservasConfirmadas: number): boolean {
  return vagasRestantes(capacidade, reservasConfirmadas) === 0;
}
