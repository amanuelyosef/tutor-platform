import type { ISystemConfigService } from '@/services/interfaces/configService';
import type { SystemConfig } from '@/types/domain';
import { loadMockState, saveMockState } from './mockStore';

export const mockConfigService: ISystemConfigService = {
  async getSystemConfig(): Promise<SystemConfig> {
    const state = loadMockState();
    return {
      ...state.systemConfig,
      rankingWeights: { ...state.systemConfig.rankingWeights },
    };
  },

  async updateSystemConfig(patch: Partial<SystemConfig>): Promise<SystemConfig> {
    const state = loadMockState();
    state.systemConfig = {
      ...state.systemConfig,
      ...patch,
      rankingWeights: {
        ...state.systemConfig.rankingWeights,
        ...(patch.rankingWeights ?? {}),
      },
    };
    saveMockState(state);
    return {
      ...state.systemConfig,
      rankingWeights: { ...state.systemConfig.rankingWeights },
    };
  },
};
