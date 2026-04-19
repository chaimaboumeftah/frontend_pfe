import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { AppHeaderComponent } from '../../components/app-header/app-header.component';

@Component({
  selector: 'app-protected-layout',
  imports: [RouterOutlet, AppHeaderComponent],
  templateUrl: './protected-layout.component.html',
  styleUrl: './protected-layout.component.css'
})
export class ProtectedLayoutComponent {}
