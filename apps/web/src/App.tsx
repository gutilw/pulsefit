import { StatusServidor } from './components/StatusServidor.tsx';
export function App() {
  return (
    <main className="min-h-dvh bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center gap-4 p-4">
      <h1 className="text-4xl font-bold">
        Pulse<span className="text-green-500">Fit</span>
      </h1>
      <p className="text-zinc-400">Sua academia no bolso.</p>

      <StatusServidor />
    </main>
  );
}
