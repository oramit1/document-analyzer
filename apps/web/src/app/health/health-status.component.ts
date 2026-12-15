import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DependencyStatus } from '@app/shared';
import { HealthService } from './health.service';

@Component({
  selector: 'app-health-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './health-status.component.html',
  styles: `
    .down {
      color: #b00020;
    }
  `,
})
export class HealthStatusComponent {
  private readonly healthService = inject(HealthService);

  protected readonly up = DependencyStatus.Up;
  protected readonly health = rxResource({
    stream: () => this.healthService.getCoreApiHealth(),
  });

  protected reload(): void {
    this.health.reload();
  }
}
