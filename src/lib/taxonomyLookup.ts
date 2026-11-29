import { curriculumService } from '@/services';
import type { Curriculum, GradeLevel, Subject } from '@/types/domain';

export interface TaxonomyMaps {
  curriculumMap: Map<string, Curriculum>;
  gradeMap: Map<string, GradeLevel>;
  subjectMap: Map<string, Subject>;
}

/**
 * Loads all curricula, grades, and subjects into fast lookup maps.
 */
export async function loadTaxonomyMaps(): Promise<TaxonomyMaps> {
  const allCurricula = await curriculumService.getCurricula(false);
  const curriculumMap = new Map<string, Curriculum>(allCurricula.map((c) => [c.id, c]));
  const gradeMap = new Map<string, GradeLevel>();
  const subjectMap = new Map<string, Subject>();

  await Promise.all(
    allCurricula.map(async (curr) => {
      const [grades, subjects] = await Promise.all([
        curriculumService.getGradesByCurriculum(curr.id),
        curriculumService.getSubjectsByCurriculum(curr.id, false),
      ]);
      grades.forEach((g) => gradeMap.set(g.id, g));
      subjects.forEach((s) => subjectMap.set(s.id, s));
    }),
  );

  return { curriculumMap, gradeMap, subjectMap };
}
