import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HealthStatusComponent } from './health/health-status.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HealthStatusComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
