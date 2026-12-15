import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { HealthResponse } from '@app/shared';
import type { Observable } from 'rxjs';

const HEALTH_URL = '/api/health';

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  getCoreApiHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(HEALTH_URL);
  }
}
