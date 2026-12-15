import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DependencyStatus, type HealthResponse } from '@app/shared';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { HealthController } from './../src/health/health.controller.js';
import { HealthService } from './../src/health/health.service.js';

describe('GET /health (e2e)', () => {
  let app: INestApplication<App>;
  const healthy: HealthResponse = {
    status: DependencyStatus.Up,
    mongo: DependencyStatus.Up,
    redis: DependencyStatus.Up,
  };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: { check: () => Promise.resolve(healthy) } }],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('returns the dependency status', () => {
    return request(app.getHttpServer()).get('/health').expect(200).expect(healthy);
  });

  afterEach(async () => {
    await app.close();
  });
});
