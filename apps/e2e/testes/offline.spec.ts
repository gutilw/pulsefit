import { expect, test, type Page } from '@playwright/test';
import { SITE_FINAL } from '../portas';

/**
 * 📶 O PWA DE VERDADE, sem internet: Service Worker, IndexedDB e sincronização.
 * Roda na VERSÃO FINAL do site (o Service Worker só existe no build).
 *
 * É o mesmo roteiro feito à mão no celular:
 * abre o treino com internet → corta a internet → o app abre do cache → registra o treino →
 * fica "esperando internet" → a internet volta → o treino chega na API sozinho.
 */
test.use({ baseURL: SITE_FINAL });

const hojeEmBrasilia = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Login pela tela, como uma pessoa faria */
async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pulsefit123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/aulas$/);
}

test('sem internet: o app abre do cache, o treino fica guardado e sincroniza quando a internet volta', async ({
  page,
  context,
}) => {
  // 1. Com internet: entra e abre o treino (a ficha é guardada no aparelho)
  await entrar(page, 'aluno@pulsefit.dev');
  await page.getByRole('link', { name: /Treino/ }).click();
  await expect(page.getByRole('heading', { name: /Treino A/ })).toBeVisible();

  // O Service Worker precisa estar instalado e no controle da página para atender offline
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // 2. Corta a internet e RECARREGA: quem entrega a tela agora é o Service Worker (cache)
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(/Você está offline/)).toBeVisible();
  await expect(page.getByText(/ficha guardada no aparelho/)).toBeVisible();

  // 3. Registra o treino sem internet: fica guardado no IndexedDB, esperando
  await page.getByLabel('Série 1 de Supino reto feita').check();
  await page.getByRole('button', { name: /Concluir treino/ }).click();
  await expect(page.getByText('Treino registrado!', { exact: false })).toBeVisible();
  await expect(page.getByText('1 treino esperando internet para ser enviado.')).toBeVisible();

  // 4. A internet volta: o app envia sozinho e o aviso some
  await context.setOffline(false);
  await expect(page.getByText(/treino esperando internet/)).toBeHidden({ timeout: 15_000 });

  // 5. Confere na API: o gráfico de evolução do supino ganhou um ponto HOJE
  const exercicios = await page.evaluate(async () => {
    const r = await fetch('/api/auth/refresh', { method: 'POST' });
    const { accessToken } = (await r.json()) as { accessToken: string };
    const lista = await fetch('/api/relatorios/exercicios-feitos', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const supino = ((await lista.json()) as { id: string; nome: string }[]).find(
      (e) => e.nome === 'Supino reto',
    )!;
    const evolucao = await fetch(`/api/relatorios/evolucao-carga?exercicioId=${supino.id}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return (await evolucao.json()) as { pontos: { dia: string }[] };
  });
  expect(exercicios.pontos.at(-1)!.dia).toBe(hojeEmBrasilia());
});
