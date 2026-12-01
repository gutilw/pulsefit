import type { MinhaAssinatura } from '@pulsefit/contracts';
import { hojeEmBrasilia, somarMeses } from '@pulsefit/domain';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fingirApi, renderizarApp, sessaoDeAluno } from './renderizarApp';

const hoje = hojeEmBrasilia();
const doBanco = (dia: string) => `${dia}T00:00:00.000Z`;
/** Troca espaços especiais (o "R$ 1" usa um espaço que não quebra linha) por espaço comum */
const texto = (el: HTMLElement) => el.textContent?.replace(/\s/g, ' ') ?? '';

const planos = [
  {
    id: 'p1',
    nome: 'Básico Mensal',
    valorMensalCentavos: 9990,
    duracaoMeses: 1,
    limiteAulasSemana: 3,
    acessoTodasUnidades: false,
    ativo: true,
  },
  {
    id: 'p3',
    nome: 'Black Anual',
    valorMensalCentavos: 14990,
    duracaoMeses: 12,
    limiteAulasSemana: null,
    acessoTodasUnidades: true,
    ativo: true,
  },
];
const unidades = [
  { id: 'u1', nome: 'PulseFit Centro', cidade: 'São Paulo', estado: 'SP', capacidadeMaxima: 120 },
  {
    id: 'u2',
    nome: 'PulseFit Savassi',
    cidade: 'Belo Horizonte',
    estado: 'MG',
    capacidadeMaxima: 80,
  },
];

function mensalidade(id: string, vencimento: string, valor: number, mudancas = {}) {
  return {
    id,
    vencimento: doBanco(vencimento),
    valorOriginalCentavos: valor,
    taxaMatricula: false,
    status: 'ABERTA' as const,
    pagoEm: null,
    descontoCentavos: null,
    multaCentavos: null,
    jurosCentavos: null,
    valorPagoCentavos: null,
    ...mudancas,
  };
}

const assinatura: NonNullable<MinhaAssinatura> = {
  id: 'a1',
  alunoId: 'al1',
  planoId: 'p3',
  unidadeId: 'u1',
  inicio: doBanco(hoje),
  fim: doBanco(somarMeses(hoje, 12)),
  formaPagamento: 'PIX',
  status: 'PENDENTE',
  plano: {
    id: 'p3',
    nome: 'Black Anual',
    duracaoMeses: 12,
    valorMensalCentavos: 14990,
    limiteAulasSemana: null,
  },
  unidade: { id: 'u1', nome: 'PulseFit Centro' },
  mensalidades: [
    mensalidade('taxa', hoje, 9990, { taxaMatricula: true }),
    mensalidade('m1', hoje, 14990),
    mensalidade('m2', somarMeses(hoje, 1), 14990),
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe('tela Meu plano (/plano)', () => {
  describe('sem assinatura: contratar', () => {
    it('mostra os planos, as unidades e as formas de pagamento', async () => {
      fingirApi({
        ...sessaoDeAluno,
        'GET /api/assinaturas/minha': new Response(''),
        'GET /api/planos': Response.json(planos),
        'GET /api/unidades': Response.json(unidades),
      });
      await renderizarApp('/plano');

      expect(await screen.findByRole('heading', { name: 'Escolha seu plano' })).toBeInTheDocument();
      expect(await screen.findByRole('radio', { name: /Black Anual/ })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /Básico Mensal/ })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Unidade' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'PIX' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Boleto' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Cartão' })).toBeInTheDocument();
      expect(texto(screen.getByRole('radio', { name: /Black Anual/ }).closest('label')!)).toContain(
        'R$ 149,90/mês',
      );
    });

    it('🧾 contratar: envia o pedido e passa a mostrar a assinatura', async () => {
      let contratou = false;
      const api = fingirApi({
        ...sessaoDeAluno,
        'GET /api/assinaturas/minha': () =>
          contratou ? Response.json(assinatura) : new Response(''),
        'GET /api/planos': Response.json(planos),
        'GET /api/unidades': Response.json(unidades),
        'POST /api/assinaturas': () => {
          contratou = true;
          return Response.json(assinatura, { status: 201 });
        },
      });
      await renderizarApp('/plano');
      const usuario = userEvent.setup();

      await usuario.click(await screen.findByRole('radio', { name: /Black Anual/ }));
      await usuario.selectOptions(screen.getByRole('combobox', { name: 'Unidade' }), 'u2');
      await usuario.click(screen.getByRole('radio', { name: 'Boleto' }));
      await usuario.click(screen.getByRole('button', { name: 'Contratar' }));

      expect(await screen.findByRole('heading', { name: 'Black Anual' })).toBeInTheDocument();
      const envio = api.mock.calls.find(
        ([url, init]) => url === '/api/assinaturas' && init?.method === 'POST',
      )!;
      expect(JSON.parse(envio[1]!.body as string)).toEqual({
        planoId: 'p3',
        unidadeId: 'u2',
        formaPagamento: 'BOLETO',
      });
    });

    it('se a API recusar a contratação, mostra o motivo', async () => {
      fingirApi({
        ...sessaoDeAluno,
        'GET /api/assinaturas/minha': new Response(''),
        'GET /api/planos': Response.json(planos),
        'GET /api/unidades': Response.json(unidades),
        'POST /api/assinaturas': Response.json(
          { message: 'Você já tem uma assinatura em andamento' },
          { status: 409 },
        ),
      });
      await renderizarApp('/plano');
      const usuario = userEvent.setup();

      await usuario.click(await screen.findByRole('radio', { name: /Black Anual/ }));
      await usuario.click(screen.getByRole('button', { name: 'Contratar' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Você já tem uma assinatura em andamento',
      );
    });
  });

  describe('com assinatura: mensalidades', () => {
    it('mostra o plano, a situação e as mensalidades', async () => {
      fingirApi({ ...sessaoDeAluno, 'GET /api/assinaturas/minha': Response.json(assinatura) });
      await renderizarApp('/plano');

      expect(await screen.findByRole('heading', { name: 'Black Anual' })).toBeInTheDocument();
      expect(screen.getByText('Aguardando o 1º pagamento')).toBeInTheDocument();
      expect(screen.getByText(/PulseFit Centro/)).toBeInTheDocument();
      expect(screen.getByRole('listitem', { name: 'Taxa de matrícula' })).toBeInTheDocument();
      expect(screen.getByRole('listitem', { name: 'Mensalidade 1 de 12' })).toBeInTheDocument();
      expect(screen.getByRole('listitem', { name: 'Mensalidade 2 de 12' })).toBeInTheDocument();
    });

    it('🧮 mostra o valor de HOJE com a calculadora (PIX anual em dia = R$ 121,04)', async () => {
      fingirApi({ ...sessaoDeAluno, 'GET /api/assinaturas/minha': Response.json(assinatura) });
      await renderizarApp('/plano');

      const m1 = await screen.findByRole('listitem', { name: 'Mensalidade 1 de 12' });
      expect(texto(m1)).toContain('R$ 121,04');
      const taxa = screen.getByRole('listitem', { name: 'Taxa de matrícula' });
      expect(texto(taxa)).toContain('R$ 94,90'); // taxa: só os 5% do PIX
    });

    it('💳 pagar: chama a API e avisa o valor pago', async () => {
      let pagou = false;
      const paga = {
        ...assinatura.mensalidades[1]!,
        status: 'PAGA' as const,
        pagoEm: new Date().toISOString(),
        descontoCentavos: 2886,
        multaCentavos: 0,
        jurosCentavos: 0,
        valorPagoCentavos: 12104,
      };
      const api = fingirApi({
        ...sessaoDeAluno,
        'GET /api/assinaturas/minha': () =>
          Response.json(
            pagou
              ? {
                  ...assinatura,
                  status: 'ATIVA',
                  mensalidades: [assinatura.mensalidades[0], paga, assinatura.mensalidades[2]],
                }
              : assinatura,
          ),
        'POST /api/mensalidades/m1/pagamento': () => {
          pagou = true;
          return Response.json(paga);
        },
      });
      await renderizarApp('/plano');

      const m1 = await screen.findByRole('listitem', { name: 'Mensalidade 1 de 12' });
      await userEvent.setup().click(within(m1).getByRole('button', { name: 'Pagar' }));

      expect(texto(await screen.findByRole('status'))).toContain('Pagamento confirmado: R$ 121,04');
      await waitFor(() => expect(screen.getByText('Ativa')).toBeInTheDocument());
      expect(
        api.mock.calls.filter(([url]) => url === '/api/assinaturas/minha').length,
      ).toBeGreaterThan(1);
    });

    it('mensalidade paga: mostra quando e quanto foi pago, sem botão', async () => {
      const paga = {
        ...assinatura.mensalidades[1]!,
        status: 'PAGA' as const,
        pagoEm: new Date().toISOString(),
        valorPagoCentavos: 12104,
      };
      fingirApi({
        ...sessaoDeAluno,
        'GET /api/assinaturas/minha': Response.json({
          ...assinatura,
          status: 'ATIVA',
          mensalidades: [paga],
        }),
      });
      await renderizarApp('/plano');

      const m1 = await screen.findByRole('listitem', { name: 'Mensalidade 1 de 12' });
      expect(texto(m1)).toContain('Paga');
      expect(texto(m1)).toContain('R$ 121,04');
      expect(within(m1).queryByRole('button')).toBeNull();
    });

    it('erro ao pagar: mostra o motivo', async () => {
      fingirApi({
        ...sessaoDeAluno,
        'GET /api/assinaturas/minha': Response.json(assinatura),
        'POST /api/mensalidades/m1/pagamento': Response.json(
          { message: 'Esta mensalidade não está em aberto' },
          { status: 409 },
        ),
      });
      await renderizarApp('/plano');

      const m1 = await screen.findByRole('listitem', { name: 'Mensalidade 1 de 12' });
      await userEvent.setup().click(within(m1).getByRole('button', { name: 'Pagar' }));

      expect(await within(m1).findByRole('alert')).toHaveTextContent(
        'Esta mensalidade não está em aberto',
      );
    });
  });

  it('se não carregar: mostra o erro', async () => {
    fingirApi({
      ...sessaoDeAluno,
      'GET /api/assinaturas/minha': Response.json({ message: 'x' }, { status: 500 }),
    });
    await renderizarApp('/plano');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar seu plano.',
    );
  });
});
