import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { PlanoService } from '../../core/plano.service';
import { EventosService, eventoVazio } from '../../core/eventos.service';
import { problema } from '../../core/esquemas/base';
import { acaoForm, compromissoForm } from '../../core/esquemas/formularios';
import { textoErro } from '../../core/erros';
import { Acao, Categoria, MetaDistrito, Plano, Swot, acaoVazia } from '../../core/models';
import { AnexosComponent } from '../anexos/anexos.component';
import { ETAPAS } from './etapas';
import { INDICADORES, MISSAO, PRIORIDADES, SWOT_EXEMPLOS, VISAO, W2H } from '../../data/cartilha';
import { IcoComponent } from '../../ui/ico.component';

type ChaveSwot = keyof Swot;

@Component({
  selector: 'app-planejamento',
  standalone: true,
  imports: [FormsModule, RouterLink, AnexosComponent, IcoComponent],
  templateUrl: './planejamento.component.html',
})
export class PlanejamentoComponent implements OnInit {
  private auth = inject(AuthService);
  private planos = inject(PlanoService);
  private eventos = inject(EventosService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly etapas = ETAPAS;
  readonly missao = MISSAO;
  readonly visao = VISAO;
  readonly prioridadesCartilha = PRIORIDADES;
  readonly indicadores = INDICADORES;
  readonly w2h = W2H;
  readonly swotQuadros: { chave: ChaveSwot; titulo: string; sub: string; cor: string }[] = [
    { chave: 'forcas', titulo: 'Forças', sub: 'internas · o que temos de bom', cor: '#2E7D4B' },
    { chave: 'fraquezas', titulo: 'Fraquezas', sub: 'internas · o que precisa melhorar', cor: '#C83232' },
    { chave: 'oportunidades', titulo: 'Oportunidades', sub: 'externas · portas abertas', cor: '#1F5FA6' },
    { chave: 'ameacas', titulo: 'Ameaças', sub: 'externas · riscos ao redor', cor: '#8A6510' },
  ];
  readonly swotExemplos = SWOT_EXEMPLOS;

  plano: Plano | null = null;
  distritoFixo = false;
  etapa = signal(0);
  salvando = signal(false);
  mensagem = signal('');
  erro = signal('');
  enviadas = signal<Set<number>>(new Set());

  uid = '';

  async ngOnInit() {
    this.uid = this.auth.user()?.uid ?? '';
    let p: Plano;
    try { p = await this.planos.carregar(this.uid); } catch (e) { this.erro.set(textoErro(e)); return; }
    const perfil = this.auth.perfil();
    // Quem escolheu a vaga na lista fica sempre com o nome dela; cadastros antigos ainda podem editar.
    this.distritoFixo = !!perfil?.vaga;
    if (perfil && (this.distritoFixo || !p.distrito)) p.distrito = perfil.distrito;
    if (!p.coordenador && perfil) p.coordenador = perfil.nome;
    for (const i of INDICADORES) if (!p.metas[i.id]) p.metas[i.id] = { meta: '', junho: '', dezembro: '' };
    this.plano = p;
    const q = Number(this.route.snapshot.queryParamMap.get('etapa'));
    if (q >= 0 && q < ETAPAS.length) this.etapa.set(q);
  }

  meta(id: string): MetaDistrito {
    return this.plano!.metas[id];
  }

  // ----- SWOT -----
  addSwot(k: ChaveSwot) { this.plano!.swot[k].push(''); }
  delSwot(k: ChaveSwot, i: number) {
    this.plano!.swot[k].splice(i, 1);
    if (!this.plano!.swot[k].length) this.plano!.swot[k].push('');
  }
  usarExemplos(k: ChaveSwot) {
    const atuais = this.plano!.swot[k].filter((x) => x.trim());
    const novos = this.swotExemplos[k].filter((x) => !atuais.includes(x));
    this.plano!.swot[k] = [...atuais, ...novos];
  }

  // ----- Prioridades -----
  usarPrioridade(i: number, titulo: string) { this.plano!.prioridades[i] = titulo; }

  // ----- Ações -----
  addAcao() { this.plano!.acoes.push(acaoVazia()); }
  delAcao(i: number) {
    if (!confirm('Remover esta ação?')) return;
    this.plano!.acoes.splice(i, 1);
    if (!this.plano!.acoes.length) this.plano!.acoes.push(acaoVazia());
  }
  campo(a: Acao, c: string): string { return (a as any)[c] ?? ''; }
  setCampo(a: Acao, c: string, v: string) { (a as any)[c] = v; }

  async enviarAoCalendario(a: Acao, i: number) {
    const falta = problema(acaoForm, { oque: a.oque, data: a.data });
    if (falta) { this.erro.set(falta); return; }
    const cat = this.categoriaDaAcao(a);
    this.erro.set('');
    try {
      await this.eventos.salvar({ ...eventoVazio(a.data), titulo: a.oque, local: a.onde, responsavel: a.quem, categoria: cat });
    } catch (e) {
      this.erro.set(textoErro(e));
      return;
    }
    this.enviadas.update((s) => new Set(s).add(i));
    this.mensagem.set(this.auth.isGeral() ? 'Ação enviada ao calendário!' : 'Ação enviada ao calendário! Ela aguarda a aprovação do seu superior.');
  }

  private categoriaDaAcao(a: Acao): Categoria {
    const t = `${a.oque} ${a.porque}`.toLowerCase();
    if (/ranking|excelente|estrela/.test(t)) return 'ranking';
    if (/líder|lider|capacita|diretori/.test(t)) return 'lideranca';
    if (/novo|implant|abrir|reativ|expans|congrega/.test(t)) return 'expansao';
    if (/visita|fechament|risco|recupera/.test(t)) return 'recuperacao';
    if (/reuni/.test(t)) return 'reuniao';
    return 'evento';
  }

  // ----- Navegação e gravação -----
  irPara(i: number) {
    this.etapa.set(i);
    this.mensagem.set('');
    this.erro.set('');
    this.router.navigate([], { queryParams: { etapa: i }, replaceUrl: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Devolve false se a gravação falhar, para ninguém sair da tela achando que salvou. */
  async salvar(concluir = false): Promise<boolean> {
    if (!this.plano) return false;
    this.salvando.set(true);
    this.erro.set('');
    try {
      const id = ETAPAS[this.etapa()].id;
      if (concluir && !this.plano.etapasConcluidas.includes(id)) this.plano.etapasConcluidas.push(id);
      await this.planos.salvar(this.uid, this.plano);
      this.mensagem.set('Salvo com sucesso ✔');
      if (concluir && this.etapa() < ETAPAS.length - 1) this.irPara(this.etapa() + 1);
      return true;
    } catch (e) {
      this.erro.set(textoErro(e));
      return false;
    } finally {
      this.salvando.set(false);
    }
  }

  feito(id: string) { return this.plano?.etapasConcluidas.includes(id) ?? false; }

  async concluirTudo() {
    if (!this.plano) return;
    const falta = problema(compromissoForm, this.plano.compromisso);
    if (falta) { this.erro.set(falta); return; }
    if (!this.plano.compromisso.data) this.plano.compromisso.data = new Date().toISOString().slice(0, 10);
    if (!(await this.salvar(true))) return;
    this.router.navigateByUrl('/calendario');
  }
}
