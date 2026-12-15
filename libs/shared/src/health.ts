export enum DependencyStatus {
  Up = 'up',
  Down = 'down',
}

export interface HealthResponse {
  status: DependencyStatus;
  mongo: DependencyStatus;
  redis: DependencyStatus;
}
