/** Erro com texto pronto para a tela */
export class Aviso extends Error {}

export function textoErro(e: unknown): string {
  if (e instanceof Aviso) return e.message;
  const code = (e as { code?: string })?.code ?? '';
  console.error(e);
  if (code === 'permission-denied') return 'Você não tem permissão para isso, ou as regras do Firestore ainda não foram publicadas.';
  if (code === 'failed-precondition') return 'O banco ainda está preparando a busca (índices). Espere alguns minutos e tente de novo.';
  if (code === 'resource-exhausted') return 'O limite gratuito de hoje acabou. Tente de novo amanhã.';
  return 'Não foi possível concluir. Verifique a internet e tente de novo.';
}
