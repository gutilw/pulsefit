import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * 🚪 CHECK-IN NA RECEPÇÃO: duas pessoas, dois navegadores (como na academia).
 * O aluno mostra o QR no celular dele; a recepção registra a entrada pelo código do QR
 * (o mesmo caminho da câmera, só que colando o texto: a câmera não existe no robô).
 */

async function entrarComo(browser: Browser, email: string): Promise<Page> {
  const contexto = await browser.newContext(); // sessão separada, como outro aparelho
  const page = await contexto.newPage();
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill('pulsefit123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).not.toHaveURL(/\/entrar/);
  return page;
}

test('a recepção lê o QR do aluno, libera a entrada e a lotação sobe ao vivo', async ({
  browser,
}) => {
  // O aluno abre o QR no celular dele
  const aluno = await entrarComo(browser, 'aluno@pulsefit.dev');
  await aluno.getByRole('link', { name: /Meu QR/ }).click();
  const qr = aluno.getByRole('img', { name: 'QR Code de check-in' });
  await expect(qr).toHaveAttribute('data-conteudo', /^[0-9a-f-]{36}\.\d{6}$/);
  const codigo = (await qr.getAttribute('data-conteudo'))!;

  // A recepção, no computador dela
  const recepcao = await entrarComo(browser, 'recepcao@pulsefit.dev');
  await recepcao.getByRole('link', { name: /Recepção/ }).click();
  await expect(recepcao).toHaveURL(/\/recepcao$/);
  const lotacao = recepcao.getByText(/\d+ de \d+ pessoas/);
  await expect(lotacao).toBeVisible();
  const antes = Number((await lotacao.innerText()).split(' ')[0]);

  await recepcao.getByLabel('Código do QR').fill(codigo);
  await recepcao.getByRole('button', { name: 'Registrar entrada' }).click();

  await expect(recepcao.getByRole('status', { name: 'Resultado do check-in' })).toContainText(
    'Entrada liberada: Aluno de Exemplo',
  );
  // A lotação (SSE, ao vivo) sobe sozinha, sem recarregar
  await expect(lotacao).toHaveText(new RegExp(`^${antes + 1} de \\d+ pessoas$`));

  // O mesmo QR de novo: já está lá dentro, então a entrada é recusada
  await recepcao.getByLabel('Código do QR').fill(codigo);
  await recepcao.getByRole('button', { name: 'Registrar entrada' }).click();
  await expect(recepcao.getByRole('alert')).toBeVisible();
});
