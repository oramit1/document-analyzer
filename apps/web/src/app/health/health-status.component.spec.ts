import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DependencyStatus, type HealthResponse } from '@app/shared';
import { HealthStatusComponent } from './health-status.component';

describe('HealthStatusComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HealthStatusComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('shows the Core API status', async () => {
    const fixture = TestBed.createComponent(HealthStatusComponent);
    fixture.detectChanges();
    const healthy: HealthResponse = {
      status: DependencyStatus.Up,
      mongo: DependencyStatus.Up,
      redis: DependencyStatus.Up,
    };

    httpTesting.expectOne('/api/health').flush(healthy);
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('MongoDB');
    expect(text).toContain('up');
  });

  it('shows an error when the Core API is unreachable', async () => {
    const fixture = TestBed.createComponent(HealthStatusComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/health').flush('down', { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    const alert = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('unreachable');
  });
});
