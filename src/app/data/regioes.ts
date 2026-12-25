/** Regiões e distritos da associação. Ao mudar aqui, mude também a função vagas() em firestore.rules. */
export const REGIOES: { numero: number; distritos: string[] }[] = [
  { numero: 1, distritos: ['Central', 'Graças', 'Arruda', 'Casa Amarela', 'Linha do Tiro', 'Várzea'] },
  { numero: 2, distritos: ['Mustardinha', 'Cavaleiro', 'Curado', 'Jaboatão'] },
  { numero: 3, distritos: ['Aeroporto', 'Boa Viagem', 'Cajueiro Seco', 'Prazeres', 'Marcos Freire', 'IPSEP', 'Ibura'] },
  { numero: 4, distritos: ['Paulista', 'Olinda', 'Ouro Preto', 'Maranguape'] },
  { numero: 5, distritos: ['Abreu e Lima', 'Cruz de Rebouças', 'Goiana'] },
  { numero: 6, distritos: ['Aldeia', 'Araçoiaba', 'Camaragibe', 'Jardim Penedo', 'São Lourenço'] },
  { numero: 7, distritos: ['Cajá', 'Carpina', 'Jardim Neópolis', 'Timbaúba'] },
  { numero: 8, distritos: ['Redenção', 'Vitória'] },
  { numero: 9, distritos: ['Cabo', 'Ponte dos Carvalhos', 'Porto de Galinhas', 'Escada', 'Palmares'] },
];

export type TipoCoordenador = 'regional' | 'distrital';

/** Cada vaga só pode ter um coordenador. O id é o documento em vagas/{id}. */
export interface Vaga {
  id: string;
  tipo: TipoCoordenador;
  regiao: number;
  /** Nome curto, para o select */
  rotulo: string;
  /** Nome completo, gravado no perfil */
  nome: string;
}

const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');

export const VAGAS: Vaga[] = REGIOES.flatMap(({ numero, distritos }) => [
  { id: `regiao-${numero}`, tipo: 'regional' as const, regiao: numero, rotulo: `Região ${numero}`, nome: `Região ${numero}` },
  ...distritos.map((d) => ({
    id: `distrito-${slug(d)}`, tipo: 'distrital' as const, regiao: numero, rotulo: d, nome: `Distrito ${d}`,
  })),
]);

/** Ex.: "Coordenador(a) distrital · Região 4". Cadastros antigos, sem vaga, ficam com o texto genérico. */
export function descreverCargo(p: { papel: string; vaga?: string }): string {
  if (p.papel === 'geral') return 'Administrador';
  if (p.papel === 'diretor') return 'Diretor(a) de clube';
  const v = VAGAS.find((x) => x.id === p.vaga);
  if (!v) return 'Distrito / região';
  return v.tipo === 'regional' ? 'Coordenador(a) regional' : `Coordenador(a) distrital · Região ${v.regiao}`;
}
