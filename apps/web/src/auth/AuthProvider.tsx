import type { LoginResposta, UsuarioPublico } from '@pulsefit/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, renovarSessao } from '../api/cliente';
import { sessao } from '../api/sessao';
import { esquecerUsuario, lembrarUsuario, usuarioLembrado } from './ultimoUsuario';

export interface Auth {
  /** Quem está logado (null = ninguém) */
  usuario: UsuarioPublico | null;
  entrar: (email: string, senha: string) => Promise<UsuarioPublico>;
  sair: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

/**
 * Sabe QUEM ESTÁ LOGADO no app inteiro.
 * Ao abrir o app, tenta recuperar a sessão pelo cookie de renovação
 * (assim, recarregar a página não desloga ninguém).
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [usuario, setUsuario] = useState<UsuarioPublico | null>(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    void renovarSessao().then((dados) => {
      if (dados) {
        lembrarUsuario(dados.usuario);
        setUsuario(dados.usuario);
      } else if (!navigator.onLine) {
        // SEM INTERNET não dá para conferir a sessão: segue com quem estava logado neste
        // aparelho (modo offline). Quando a internet voltar, a sessão é renovada pelo cookie.
        setUsuario(usuarioLembrado());
      } else {
        esquecerUsuario(); // com internet, a API disse que não há sessão
        setUsuario(null);
      }
      setVerificando(false);
    });
  }, []);

  const entrar = useCallback(async (email: string, senha: string) => {
    const dados = await api<LoginResposta>('/auth/login', {
      metodo: 'POST',
      corpo: { email, senha },
    });
    sessao.definirToken(dados.accessToken);
    lembrarUsuario(dados.usuario);
    setUsuario(dados.usuario);
    return dados.usuario;
  }, []);

  const sair = useCallback(async () => {
    await api('/auth/logout', { metodo: 'POST' }).catch(() => undefined);
    sessao.limpar();
    esquecerUsuario();
    queryClient.clear(); // esquece os dados do usuário anterior
    setUsuario(null);
  }, [queryClient]);

  const valor = useMemo(() => ({ usuario, entrar, sair }), [usuario, entrar, sair]);

  if (verificando) {
    return (
      <div className="min-h-dvh grid place-items-center bg-zinc-950 text-zinc-400" role="status">
        Carregando...
      </div>
    );
  }

  return <AuthContext value={valor}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth precisa estar dentro do <AuthProvider>');
  return auth;
}
