import { hojeEmBrasilia, somarDias } from '@pulsefit/domain';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAdmin, sessaoDeRecepcao } from './renderizarApp';

const hoje = hojeEmBrasilia();

const historico = [
  {
    id: 'v2',
    chave: 'TAXA_MATRICULA',
    valorCentavos: 12990,
    vigenteDesde: somarDias(hoje, 10),
    vigenteAgora: false,
  },
  {
    id: 'v1',
    chave: 'TAXA_MATRICULA',
    valorCentavos: 9990,
    vigenteDesde: '2026-01-01',
    vigenteAgora: true,
  },
];

/** API de mentira do admin; guarda o que foi enviado em cada POST */
function apiDoAdmin() {
  const enviados: Record<string, unknown[]> = { unidades: [], planos: [], valores: [] };
  const guardar =
    (onde: string, resposta: (corpo: Record<string, unknown>) => object) => (init: RequestInit) => {
      const corpo = JSON.parse(String(init.body)) as Record<string, unknown>;
      enviados[onde]!.push(corpo);
      return Response.json(resposta(corpo), { status: 201 });
    };
  fingirApi({
    ...sessaoDeAdmin,
    'GET /api/financeiro/valores': Response.json(historico),
    'POST /api/unidades': guardar('unidades', (c) => ({ id: 'u1', ...c })),
    'POST /api/planos': guardar('planos', (c) => ({ id: 'p1', ativo: true, ...c })),
    'POST /api/financeiro/valores': guardar('valores', (c) => ({
      id: 'v3',
      vigenteAgora: false,
      ...c,
    })),
  });
  return enviados;
}

const secao = (nome: string) => screen.findByRole('region', { name: nome });

describe('Cadastros do admin (/cadastros)', () => {
  it('cadastra uma unidade', async () => {
    const enviados = apiDoAdmin();
    await renderizarApp('/cadastros');
    const s = await secao('Nova unidade');
    const u = userEvent.setup();

    await u.type(within(s).getByLabelText('Nome da unidade'), 'PulseFit Moema');
    await u.type(within(s).getByLabelText('Cidade'), 'São Paulo');
    await u.type(within(s).getByLabelText('UF'), 'sp');
    await u.type(within(s).getByLabelText(/Lotação máxima/), '90');
    await u.click(within(s).getByRole('button', { name: 'Cadastrar unidade' }));

    expect(await within(s).findByRole('status')).toHaveTextContent(
      'Unidade PulseFit Moema cadastrada',
    );
    expect(enviados.unidades).toEqual([
      { nome: 'PulseFit Moema', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 90 },
    ]);
  });

  it('cadastra um plano: valor em reais vira centavos, limite vazio = ilimitado', async () => {
    const enviados = apiDoAdmin();
    await renderizarApp('/cadastros');
    const s = await secao('Novo plano');
    const u = userEvent.setup();

    await u.type(within(s).getByLabelText('Nome do plano'), 'Black Anual');
    await u.type(within(s).getByLabelText('Descrição'), 'Todas as unidades, aulas à vontade');
    await u.type(within(s).getByLabelText('Valor mensal (R$)'), '149,90');
    await u.selectOptions(within(s).getByLabelText('Duração'), '12');
    await u.click(within(s).getByLabelText('Dá acesso a todas as unidades'));
    await u.click(within(s).getByRole('button', { name: 'Cadastrar plano' }));

    expect(await within(s).findByRole('status')).toHaveTextContent(
      /Black Anual cadastrado \(R\$\s149,90\/mês\)/,
    );
    expect(enviados.planos).toEqual([
      {
        nome: 'Black Anual',
        descricao: 'Todas as unidades, aulas à vontade',
        valorMensalCentavos: 14990,
        duracaoMeses: 12,
        limiteAulasSemana: null,
        acessoTodasUnidades: true,
      },
    ]);
  });

  it('valor do plano inválido: avisa e não envia', async () => {
    const enviados = apiDoAdmin();
    await renderizarApp('/cadastros');
    const s = await secao('Novo plano');
    const u = userEvent.setup();

    await u.type(within(s).getByLabelText('Nome do plano'), 'Plano X');
    await u.type(within(s).getByLabelText('Valor mensal (R$)'), '12.5');
    await u.click(within(s).getByRole('button', { name: 'Cadastrar plano' }));

    expect(within(s).getByRole('alert')).toHaveTextContent('Valor mensal inválido');
    expect(enviados.planos).toHaveLength(0);
  });

  it('taxa de matrícula: mostra o histórico e agenda um reajuste', async () => {
    const enviados = apiDoAdmin();
    await renderizarApp('/cadastros');
    const s = await secao('Taxa de matrícula');

    const linhas = await within(s).findAllByRole('listitem');
    expect(linhas[0]).toHaveTextContent(/R\$\s129,90.*agendado/);
    expect(linhas[1]).toHaveTextContent(/desde 01\/01\/2026.*R\$\s99,90.*vale hoje/);

    const u = userEvent.setup();
    await u.type(within(s).getByLabelText('Novo valor (R$)'), '109,90');
    await u.click(within(s).getByRole('button', { name: 'Reajustar' }));

    expect(await within(s).findByRole('status')).toHaveTextContent(/R\$\s109,90/);
    expect(enviados.valores).toEqual([
      { chave: 'TAXA_MATRICULA', valorCentavos: 10990, vigenteDesde: hoje },
    ]);
  });

  it('a aba "Cadastros" aparece para o admin; a recepção não entra', async () => {
    apiDoAdmin();
    await renderizarApp('/cadastros');
    const abas = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(abas).getByRole('link', { name: /cadastros/i })).toHaveAttribute(
      'href',
      '/cadastros',
    );

    fingirApi({ ...sessaoDeRecepcao, 'GET /api/unidades': Response.json([]) });
    const { router } = await renderizarApp('/cadastros');
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/aulas'));
  });
});
