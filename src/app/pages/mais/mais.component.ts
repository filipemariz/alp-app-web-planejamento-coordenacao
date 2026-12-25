import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MenuService } from '../shell/menu.service';
import { IcoComponent } from '../../ui/ico.component';

/** No celular, as telas que não cabem na barra de baixo. */
@Component({
  selector: 'app-mais',
  standalone: true,
  imports: [RouterLink, IcoComponent],
  template: `<div class="container pagina"><div class="cab-pg"><img src="ilustra/moringa.svg" alt="" width="200" height="160"><h1>Mais</h1></div><div class="grid g4">
    <a class="card" routerLink="/perfil" style="text-decoration:none;color:inherit"><span class="ico-etapa"><app-ico nome="user" /></span><b>Meu perfil e foto</b></a>
    @for (l of menu.extras(); track l.url) { <a class="card" [routerLink]="l.url" style="text-decoration:none;color:inherit"><span class="ico-etapa"><app-ico [nome]="l.ico" /></span><b>{{ l.nome }}</b>@if (l.novos) { <span class="tag" style="--c:#C83232">{{ l.novos }}</span> }</a> }
  </div></div>`,
})
export class MaisComponent { menu = inject(MenuService); }
