import { criarAlunoSchema, type Aluno } from '@pulsefit/contracts';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { api, ErroApi } from '../../api/cliente';

export const Route = createFileRoute('/_logado/novo-aluno')({
  // Cadastro no balcão: recepção e admin (a API também confere com @Perfis)
  beforeLoad: ({ context }) => {
    const perfil = context.auth.usuario?.perfil;
    if (perfil !== 'RECEPCAO' && perfil !== 'ADMIN') throw redirect({ to: '/aulas' });
  },
  component: TelaNovoAluno,
});

const VAZIO = { nome: '', email: '', cpf: '', nascimento: '', telefone: '', senha: '' };
type Campos = typeof VAZIO;
type Erros = Partial<Record<keyof Campos, string>>;

const CAMPOS: { nome: keyof Campos; rotulo: string; tipo: string; dica?: string }[] = [
  { nome: 'nome', rotulo: 'Nome completo', tipo: 'text' },
  { nome: 'email', rotulo: 'E-mail', tipo: 'email' },
  { nome: 'cpf', rotulo: 'CPF', tipo: 'text', dica: 'Com ou sem pontos e traço' },
  { nome: 'nascimento', rotulo: 'Data de nascimento', tipo: 'date' },
  { nome: 'telefone', rotulo: 'Telefone (com DDD)', tipo: 'tel' },
  { nome: 'senha', rotulo: 'Senha provisória', tipo: 'text', dica: 'O aluno pode trocar depois' },
];

function TelaNovoAluno() {
  const [campos, setCampos] = useState<Campos>(VAZIO);
  const [erros, setErros] = useState<Erros>({});
  const [aviso, setAviso] = useState<string | null>(null);

  const cadastrar = useMutation({
    mutationFn: (dados: Campos) => api<Aluno>('/alunos', { metodo: 'POST', corpo: dados }),
    onSuccess: (aluno) => {
      setAviso(
        `✅ ${aluno.nome} cadastrado(a)! Já pode entrar no app com ${aluno.usuario.email} e a senha provisória.`,
      );
      setCampos(VAZIO);
    },
    onError: (erro) => {
      // A API também confere (ex.: CPF ou e-mail que já existem) e devolve os erros por campo
      if (erro instanceof ErroApi) {
        setErros(
          Object.fromEntries(
            Object.entries(erro.erros).map(([campo, mensagens]) => [campo, mensagens?.[0]]),
          ),
        );
      }
    },
  });

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setAviso(null);
    // Confere com o MESMO contrato da API antes de enviar
    const resultado = criarAlunoSchema.safeParse(campos);
    if (!resultado.success) {
      // Cada problema diz de qual campo é (path[0]); fica a 1ª mensagem de cada campo
      const porCampo: Erros = {};
      for (const problema of resultado.error.issues) {
        const campo = problema.path[0] as keyof Campos;
        porCampo[campo] ??= problema.message;
      }
      setErros(porCampo);
      return;
    }
    setErros({});
    cadastrar.mutate(campos);
  }

  const erroGeral =
    cadastrar.error instanceof ErroApi && Object.keys(cadastrar.error.erros).length === 0
      ? cadastrar.error.message
      : cadastrar.error && !(cadastrar.error instanceof ErroApi)
        ? 'Não foi possível cadastrar. Confira a internet e tente de novo.'
        : null;

  return (
    <section className="grid gap-5 p-4">
      <h1 className="text-2xl font-bold">Cadastrar aluno</h1>

      {aviso && (
        <p role="status" className="rounded-lg bg-green-950 px-3 py-2 text-sm text-green-200">
          {aviso}
        </p>
      )}

      <form onSubmit={enviar} noValidate className="grid gap-4">
        {CAMPOS.map((c) => {
          const id = `campo-${c.nome}`;
          const erro = erros[c.nome];
          // A dica (ou o erro) fica FORA do label e é ligada ao campo pelo aria-describedby:
          // o leitor de tela fala "CPF, ... CPF inválido"
          const descricao = erro ?? c.dica;
          return (
            <div key={c.nome} className="grid gap-1 text-sm">
              <label htmlFor={id}>{c.rotulo}</label>
              <input
                id={id}
                type={c.tipo}
                value={campos[c.nome]}
                onChange={(e) => setCampos({ ...campos, [c.nome]: e.target.value })}
                aria-invalid={!!erro}
                aria-describedby={descricao ? `${id}-descricao` : undefined}
                className="rounded-md bg-zinc-800 px-3 py-2 text-base text-zinc-100 aria-[invalid=true]:outline-2 aria-[invalid=true]:outline-red-500"
              />
              {descricao && (
                <span
                  id={`${id}-descricao`}
                  className={erro ? 'text-xs text-red-300' : 'text-xs text-zinc-500'}
                >
                  {descricao}
                </span>
              )}
            </div>
          );
        })}

        {erroGeral && (
          <p role="alert" className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-200">
            {erroGeral}
          </p>
        )}

        <button
          type="submit"
          disabled={cadastrar.isPending}
          className="rounded-lg bg-green-700 px-4 py-3 font-semibold text-white hover:bg-green-800 disabled:opacity-50"
        >
          {cadastrar.isPending ? 'Cadastrando...' : 'Cadastrar aluno'}
        </button>
      </form>
    </section>
  );
}
