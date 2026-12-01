import { useQuery } from '@tanstack/react-query';

// O "recado" que o mensageiro leva até o servidor
async function perguntarAoServidor() {
  const resposta = await fetch('/api/health'); // ← 1. qual endereço perguntar?
  if (!resposta.ok) throw new Error('O servidor respondeu com erro');
  return resposta.json();
}

export function StatusServidor() {
  const consulta = useQuery({
    queryKey: ['health'],
    queryFn: perguntarAoServidor,
  });

  // Situação A: ainda esperando
  if (consulta.isPending) {
    return <p className="text-zinc-400">Verificando...</p>; // ← 2.
  }

  // Situação B: deu erro
  if (consulta.isError) {
    return <p className="text-red-500">🔴 Servidor offline</p>; // ← 3.
  }

  // Situação C: chegou a resposta
  return <p className="text-green-500">🟢 Servidor online</p>; // ← 4.
}
