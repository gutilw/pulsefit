/** Tela provisória enquanto a de verdade não fica pronta */
export function EmConstrucao({ titulo }: { titulo: string }) {
  return (
    <section className="grid gap-2 p-4">
      <h1 className="text-2xl font-bold">{titulo}</h1>
      <p className="text-zinc-400">🚧 Em construção.</p>
    </section>
  );
}
