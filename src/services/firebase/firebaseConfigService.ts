import { doc, setDoc } from 'firebase/firestore';
import { assertFirebaseDb } from '@/lib/firebase';
import type { ISystemConfigService } from '@/services/interfaces/configService';
import type { SystemConfig } from '@/types/domain';
import { getSystemConfigDoc, stripUndefined } from './firebaseHelpers';

export const firebaseConfigService: ISystemConfigService = {
  async getSystemConfig(): Promise<SystemConfig> {
    return getSystemConfigDoc();
  },

  async updateSystemConfig(patch: Partial<SystemConfig>): Promise<SystemConfig> {
    const db = assertFirebaseDb();
    const current = await getSystemConfigDoc();

    const updated: SystemConfig = {
      ...current,
      ...patch,
      rankingWeights: {
        ...current.rankingWeights,
        ...(patch.rankingWeights ?? {}),
      },
    };

    await setDoc(
      doc(db, 'system_configs', 'default'),
      stripUndefined({
        ...updated,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true },
    );

    return {
      ...updated,
      rankingWeights: { ...updated.rankingWeights },
    };
  },
};
