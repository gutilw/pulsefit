import type { UsuarioPublico } from '@pulsefit/contracts';

/**
 * Lembra QUEM estava logado neste aparelho, para o app abrir SEM INTERNET
 * (ex.: o aluno abre o PulseFit na academia, sem sinal, para registrar o treino).
 *
 * Só guarda dados públicos (id, e-mail, perfil). A pulseira de acesso continua só na memória e
 * a de renovação no cookie protegido: sem internet não há o que roubar aqui, e quando a
 * internet volta o app renova a sessão pelo cookie normalmente.
 */
const CHAVE = 'pulsefit:ultimo-usuario';

export function lembrarUsuario(usuario: UsuarioPublico) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(usuario));
  } catch {
    // sem localStorage (aba anônima): só não abre offline
  }
}

export function usuarioLembrado(): UsuarioPublico | null {
  try {
    const texto = localStorage.getItem(CHAVE);
    return texto ? (JSON.parse(texto) as UsuarioPublico) : null;
  } catch {
    return null;
  }
}

export function esquecerUsuario() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    // nada a fazer
  }
}
