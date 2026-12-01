/**
 * Guarda a pulseira de ACESSO (access token) só na MEMÓRIA do app.
 * Não usamos localStorage de propósito: um script malicioso na página conseguiria ler de lá.
 * Se a página recarregar, a pulseira some — e o app pega outra usando a pulseira de
 * RENOVAÇÃO, que fica num cookie protegido que o JavaScript nem consegue ler.
 */
let tokenDeAcesso: string | null = null;

export const sessao = {
  pegarToken: () => tokenDeAcesso,
  definirToken: (token: string) => {
    tokenDeAcesso = token;
  },
  limpar: () => {
    tokenDeAcesso = null;
  },
};
