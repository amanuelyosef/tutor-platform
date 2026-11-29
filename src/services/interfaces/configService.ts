import type { SystemConfig } from '@/types/domain';

export interface ISystemConfigService {
  getSystemConfig(): Promise<SystemConfig>;
  updateSystemConfig(patch: Partial<SystemConfig>): Promise<SystemConfig>;
}
