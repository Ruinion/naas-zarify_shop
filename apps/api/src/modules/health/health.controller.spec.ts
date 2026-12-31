import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should return health status', () => {
    const result = controller.check();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('zarify-api');
    expect(result.version).toBeDefined();
    expect(result.timestamp).toBeDefined();
  });

  it('names the release that is running, so a deploy can see it is live', () => {
    const before = process.env.RELEASE;
    try {
      delete process.env.RELEASE;
      expect(controller.check().release).toBeNull();
      process.env.RELEASE = '072920db4b3480f55b84149a2883b4d561179765';
      expect(controller.check().release).toBe('072920db4b3480f55b84149a2883b4d561179765');
    } finally {
      if (before === undefined) delete process.env.RELEASE;
      else process.env.RELEASE = before;
    }
  });
});
