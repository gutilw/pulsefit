import { expect, test } from '@playwright/test';

/**
 * O caminho que o desafio pede: login → reservar uma aula → gerar o QR de check-in.
 * Tudo de verdade: o navegador clica, a API grava no banco, o QR é gerado no celular.
 */
test('aluno: entra, reserva uma aula e gera o QR de check-in', async ({ page }) => {
  // 1. Login
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('aluno@pulsefit.dev');
  await page.getByLabel('Senha').fill('pulsefit123');
  await page.getByRole('button', { name: 'Entrar' }).click();

  // 2. Cai na grade de aulas e reserva a primeira que tiver vaga
  await expect(page).toHaveURL(/\/aulas$/);
  const comVaga = page
    .getByRole('article')
    .filter({ has: page.getByRole('button', { name: 'Reservar', exact: true }) })
    .first();
  // Guarda QUAL cartão é (pelo id): depois do clique o botão some, e o filtro acima
  // ("o que tem botão Reservar") deixaria de achar este cartão
  const idDaAula = await comVaga.getAttribute('aria-labelledby');
  const aula = page.locator(`article[aria-labelledby="${idDaAula}"]`);
  const titulo = await aula.getByRole('heading').first().innerText();

  await aula.getByRole('button', { name: 'Reservar', exact: true }).click();
  await expect(aula.getByRole('status')).toHaveText('Reserva confirmada!');

  // 3. A reserva aparece em "Minhas reservas" (veio do banco, não da memória da tela)
  await page.getByRole('link', { name: /Reservas/ }).click();
  await expect(page.getByRole('heading', { name: 'Minhas reservas' })).toBeVisible();
  await expect(page.getByText(titulo).first()).toBeVisible();

  // 4. Meu QR: o código aparece e tem o formato "idDoAluno.código de 6 dígitos"
  await page.getByRole('link', { name: /Meu QR/ }).click();
  const qr = page.getByRole('img', { name: 'QR Code de check-in' });
  await expect(qr).toBeVisible();
  await expect(qr).toHaveAttribute('data-conteudo', /^[0-9a-f-]{36}\.\d{6}$/);
  await expect(page.getByText(/Muda em \d+ s/)).toBeVisible();
});
