import type { CookieOptions, Response } from 'express';
import { DURACAO_SESSAO_DIAS } from './sessoes.service';

export const NOME_COOKIE_SESSAO = 'pulsefit_sessao';

/**
 * O cookie onde mora a pulseira de renovação:
 * - httpOnly: o JavaScript da página NÃO consegue ler (protege contra roubo por script malicioso)
 * - sameSite strict: o navegador só envia para o próprio PulseFit
 * - secure em produção: só trafega em HTTPS
 */
const opcoes: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

export function gravarCookieSessao(res: Response, token: string) {
  res.cookie(NOME_COOKIE_SESSAO, token, {
    ...opcoes,
    maxAge: DURACAO_SESSAO_DIAS * 24 * 60 * 60 * 1000,
  });
}

export function apagarCookieSessao(res: Response) {
  res.clearCookie(NOME_COOKIE_SESSAO, opcoes);
}
