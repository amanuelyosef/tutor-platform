import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen } from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import type { Curriculum, GradeLevel, Subject } from '@/types/domain';
import { ScrollReveal } from './ScrollReveal';

export interface CurriculumCatalogItem {
  curriculum: Curriculum;
  grades: GradeLevel[];
  subjects: Subject[];
}

export interface CurriculumExplorerSectionProps {
  catalog: CurriculumCatalogItem[];
  activeCurriculumId: string;
  onSelectCurriculum: (id: string) => void;
  loading: boolean;
  isParentSignedIn: boolean;
}

export function CurriculumExplorerSection({
  catalog,
  activeCurriculumId,
  onSelectCurriculum,
  loading,
  isParentSignedIn,
}: CurriculumExplorerSectionProps) {
  const selectedEntry =
    catalog.find((entry) => entry.curriculum.id === activeCurriculumId) ?? catalog[0] ?? null;

  const basePath = isParentSignedIn ? '/parent/discover' : '/tutors';

  return (
    <section id="curricula" className="py-16 sm:py-20 bg-surface-warm/50 border-b border-border-subtle">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto space-y-3 mb-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Curricula &amp; Subjects
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-brand-900">
              Aligned With Your Child&apos;s School Curriculum
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Select your child&apos;s track and tap any subject below to view verified tutors.
            </p>
          </div>

          {/* Centered Classic Curriculum Toggle */}
          {!loading && catalog.length > 0 && (
            <div className="flex justify-center mb-8">
              <div
                role="tablist"
                aria-label="Curriculum selector"
                className="inline-flex flex-wrap justify-center rounded-2xl bg-surface-card p-1.5 border border-border-subtle shadow-2xs"
              >
                {catalog.map(({ curriculum }) => {
                  const isSelected = selectedEntry?.curriculum.id === curriculum.id;
                  return (
                    <button
                      key={curriculum.id}
                      role="tab"
                      aria-selected={isSelected}
                      type="button"
                      onClick={() => onSelectCurriculum(curriculum.id)}
                      className={cn(
                        'rounded-xl px-5 py-2 text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer',
                        isSelected
                          ? 'bg-brand-700 text-white shadow-xs'
                          : 'text-text-secondary hover:text-brand-900',
                      )}
                    >
                      {curriculum.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </ScrollReveal>

        {loading ? (
          <Skeleton className="h-72 w-full rounded-3xl" />
        ) : selectedEntry ? (
          <ScrollReveal delayMs={60}>
            <div
              key={selectedEntry.curriculum.id}
              className="animate-bp-panel-enter rounded-3xl border border-border-subtle bg-surface-card p-6 sm:p-8 shadow-xs space-y-7"
            >
              {/* Compact Grade Progression Strip */}
              <div className="space-y-3 pb-6 border-b border-border-subtle">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-brand-900">
                      {selectedEntry.curriculum.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
                      {selectedEntry.curriculum.description}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-brand-700 shrink-0">
                    {selectedEntry.grades.length} Grade Stages
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedEntry.grades.map((grade) => (
                    <span
                      key={grade.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-surface-canvas border border-border-subtle px-3 py-1 text-xs font-medium text-text-primary"
                    >
                      <span className="font-bold text-brand-700">{grade.sortOrder}.</span>
                      <span>{grade.name}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Clickable Subject Tiles */}
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Select a Subject to Find Verified Tutors
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {selectedEntry.subjects.map((subject) => (
                    <Link
                      key={subject.id}
                      to={`${basePath}?curriculumId=${encodeURIComponent(selectedEntry.curriculum.id)}&subjectId=${encodeURIComponent(subject.id)}`}
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-canvas/70 px-4 py-3.5 transition-all duration-200 hover:bg-surface-card hover:border-brand-700/40 hover:shadow-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-100/80 text-brand-700 transition-colors group-hover:bg-brand-700 group-hover:text-white">
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-brand-900 truncate">
                            {subject.name}
                          </p>
                          <p className="text-[11px] text-text-secondary truncate">
                            {subject.category}
                          </p>
                        </div>
                      </div>

                      <ArrowRight
                        className="h-4 w-4 text-text-secondary shrink-0 transition-all duration-200 group-hover:text-brand-700 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </ScrollReveal>
        ) : null}
      </div>
    </section>
  );
}
