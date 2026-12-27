import { Component } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import * as C from '../../data/cartilha';
import { IcoComponent } from '../../ui/ico.component';

@Component({
  selector: 'app-cartilha',
  standalone: true,
  imports: [RouterLink, DecimalPipe, IcoComponent],
  templateUrl: './cartilha.component.html',
})
export class CartilhaComponent {
  readonly c = C;
  readonly d = C.DIAGNOSTICO;
  readonly swot = [
    { titulo: 'Forças', sub: 'internas · o que temos de bom', cor: '#2E7D4B', itens: C.SWOT_EXEMPLOS.forcas },
    { titulo: 'Fraquezas', sub: 'internas · o que precisa melhorar', cor: '#C83232', itens: C.SWOT_EXEMPLOS.fraquezas },
    { titulo: 'Oportunidades', sub: 'externas · portas abertas', cor: '#1F5FA6', itens: C.SWOT_EXEMPLOS.oportunidades },
    { titulo: 'Ameaças', sub: 'externas · riscos ao redor', cor: '#8A6510', itens: C.SWOT_EXEMPLOS.ameacas },
  ];
  readonly indice = [
    { id: 'inicio', nome: 'Palavra inicial' },
    { id: 'planejamento', nome: 'Planejamento ≠ Calendário' },
    { id: 'missao', nome: 'Missão e visão' },
    { id: 'metas', nome: 'Metas SMART' },
    { id: 'swot', nome: 'Matriz SWOT' },
    { id: 'w2h', nome: '5W2H' },
    { id: 'diagnostico', nome: 'Diagnóstico' },
    { id: 'prioridades', nome: 'Prioridades' },
    ...C.PRIORIDADES.map((p) => ({ id: p.id, nome: `${p.num}. ${p.titulo}` })),
    { id: 'cronograma', nome: 'Cronograma' },
    { id: 'indicadores', nome: 'Indicadores' },
  ];

  readonly ranking = [
    { n: 'Iniciaram o preenchimento', v: C.DIAGNOSTICO.rankingIniciaram, c: '#1F5FA6' },
    { n: 'Não iniciaram', v: C.DIAGNOSTICO.rankingNaoIniciaram, c: '#C83232' },
    { n: 'Cinco estrelas', v: C.DIAGNOSTICO.cincoEstrelas, c: '#8A6510' },
  ];

  pct(v: number, total: number) {
    return Math.round((v / total) * 1000) / 10;
  }
}
