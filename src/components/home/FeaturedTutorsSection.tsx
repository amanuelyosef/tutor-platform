import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Briefcase, CheckCircle2, MapPin, Star } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { BRAND_CONFIG } from '@/config/brand';
import type { TutorDiscoveryItem } from '@/services/interfaces/tutorService';
import type { Curriculum, Subject } from '@/types/domain';
import { ScrollReveal } from './ScrollReveal';

export interface FeaturedTutorsSectionProps {
  tutors: TutorDiscoveryItem[];
  loading: boolean;
  curriculumMap: Map<string, Curriculum>;
  subjectMap: Map<string, Subject>;
  isParentSignedIn: boolean;
}

export function FeaturedTutorsSection({
  tutors,
  loading,
  curriculumMap,
  subjectMap,
  isParentSignedIn,
}: FeaturedTutorsSectionProps) {
  const browseAllPath = isParentSignedIn ? '/parent/discover' : '/tutors';

  return (
    <section className="py-16 sm:py-20 bg-surface-card border-b border-border-subtle">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                Vetted Educators
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-brand-900">
                Verified Tutors Ready Today
              </h2>
              <p className="text-sm sm:text-base text-text-secondary">
                Every tutor&apos;s university credentials and identity are reviewed by our team
                before parents ever see their profile.
              </p>
            </div>

            <Link
              to={browseAllPath}
              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900 transition-colors shrink-0"
            >
              <span>Browse All Tutors</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </ScrollReveal>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        ) : tutors.length === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-warm p-8 text-center">
            <p className="font-display text-base font-semibold text-brand-900">
              Verified tutors are ready in our directory
            </p>
            <p className="text-sm text-text-secondary mt-1">
              Explore educators across Cambridge International and Ethiopian National subjects.
            </p>
            <Link
              to={browseAllPath}
              className="inline-flex items-center gap-1.5 mt-4 text-sm font-semibold text-brand-700 hover:text-brand-900"
            >
              <span>Explore Tutor Directory</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {tutors.slice(0, 3).map((item, idx) => {
              const { tutor, score } = item;
              const uniqueSubjectIds = Array.from(new Set(tutor.subjectIds));
              const profileTarget = isParentSignedIn
                ? `/parent/tutors/${tutor.id}`
                : `/tutors?q=${encodeURIComponent(tutor.fullName)}`;

              const deliveryLabel =
                tutor.deliveryMode === 'BOTH'
                  ? 'Home & Online'
                  : tutor.deliveryMode === 'PHYSICAL'
                    ? 'In-Home'
                    : 'Online';

              return (
                <ScrollReveal key={tutor.id} delayMs={idx * 90}>
                  <Link
                    to={profileTarget}
                    className="group flex flex-col justify-between h-full rounded-2xl border border-border-subtle bg-surface-card p-6 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md hover:border-brand-700/30"
                  >
                    <div className="space-y-4">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Avatar
                            name={tutor.fullName}
                            src={tutor.photoUrl}
                            role="TUTOR"
                            size="lg"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h3 className="font-display text-base font-bold text-brand-900 truncate">
                                {tutor.fullName}
                              </h3>
                              <CheckCircle2
                                className="h-4 w-4 text-status-verified shrink-0"
                                aria-label="Admin Verified"
                              />
                            </div>
                            <p className="flex items-center gap-1.5 text-xs text-text-secondary mt-0.5">
                              <Briefcase className="h-3.5 w-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                              <span>
                                {tutor.yearsExperience} yrs • {deliveryLabel}
                              </span>
                            </p>
                          </div>
                        </div>

                        {score ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent-100/80 border border-amber-200 px-2.5 py-0.5 text-xs font-bold text-accent-600 shrink-0">
                            <Star className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                            {score.overallScore.toFixed(0)}
                          </span>
                        ) : (
                          <Badge variant="verified">Verified</Badge>
                        )}
                      </div>

                      {/* Concise Bio */}
                      <p className="text-sm text-text-secondary line-clamp-2 leading-relaxed">
                        {tutor.bio}
                      </p>

                      {/* Subjects */}
                      <div className="flex flex-wrap gap-1.5">
                        {uniqueSubjectIds.slice(0, 3).map((subId) => {
                          const subject = subjectMap.get(subId);
                          const currCode = subject
                            ? curriculumMap.get(subject.curriculumId)?.code
                            : undefined;
                          return (
                            <span
                              key={subId}
                              className="inline-flex items-center gap-1 rounded-lg bg-surface-canvas border border-border-subtle px-2.5 py-1 text-xs font-medium text-text-primary"
                            >
                              <BookOpen className="h-3 w-3 text-brand-700 shrink-0" aria-hidden="true" />
                              <span>
                                {subject ? subject.name : subId}
                                {currCode === 'CAMBRIDGE' ? ' • Cambridge' : ''}
                              </span>
                            </span>
                          );
                        })}
                      </div>

                      {/* Neighborhoods */}
                      {tutor.serviceAreas.length > 0 && (
                        <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                          <MapPin className="h-3.5 w-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                          <span className="truncate">{tutor.serviceAreas.join(' • ')}</span>
                        </div>
                      )}
                    </div>

                    {/* Card Footer */}
                    <div className="mt-5 pt-4 border-t border-border-subtle flex items-center justify-between">
                      <div>
                        <span className="font-display text-base font-bold text-brand-900">
                          {tutor.hourlyRateEtb} {BRAND_CONFIG.currencyCode}
                        </span>
                        <span className="text-xs text-text-secondary"> / hour</span>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 group-hover:text-brand-900">
                        View Profile
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </Link>
                </ScrollReveal>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
