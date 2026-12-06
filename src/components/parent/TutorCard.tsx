import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/Card';
import { BRAND_CONFIG } from '@/config/brand';
import { cn } from '@/lib/cn';
import type { TutorDiscoveryItem } from '@/services/interfaces/tutorService';
import type { Curriculum, Subject } from '@/types/domain';

export interface TutorCardProps {
  item: TutorDiscoveryItem;
  curriculumMap: Map<string, Curriculum>;
  subjectMap: Map<string, Subject>;
  onSelectTutor?: (item: TutorDiscoveryItem) => void;
  actionLabel?: string;
}

export function TutorCard({
  item,
  curriculumMap,
  subjectMap,
  onSelectTutor,
  actionLabel = 'View Full Profile',
}: TutorCardProps) {
  const { tutor, score, matchReasons } = item;

  const deliveryLabel =
    tutor.deliveryMode === 'BOTH'
      ? 'Physical & Online'
      : tutor.deliveryMode === 'PHYSICAL'
        ? 'Physical Only'
        : 'Online Only';

  const uniqueSubjectIds = Array.from(new Set(tutor.subjectIds));

  return (
    <Card
      onClick={
        onSelectTutor
          ? (e) => {
              if (window.getSelection()?.toString()) return;
              if ((e.target as HTMLElement).closest('a, button')) return;
              onSelectTutor(item);
            }
          : undefined
      }
      className={cn(
        'flex flex-col justify-between h-full hover:border-brand-700/35 transition-colors',
        onSelectTutor && 'cursor-pointer hover:shadow-sm',
      )}
    >
      <div>
        <CardHeader className="items-start gap-3 mb-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <Avatar name={tutor.fullName} src={tutor.photoUrl} role="TUTOR" size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-display text-base font-bold text-text-primary truncate">
                  {tutor.fullName}
                </h3>
                <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                  Verified
                </Badge>
                {tutor.isNewTutor && (
                  <Badge variant="pending" icon={<Sparkles className="h-3 w-3" />}>
                    New Verified Tutor
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap mt-1.5 text-xs text-text-secondary">
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                  {tutor.yearsExperience} yrs exp
                </span>
                <span>•</span>
                <span>{deliveryLabel}</span>
              </div>
            </div>
          </div>

          {/* Score Pill */}
          <div className="shrink-0 text-right">
            {score ? (
              <div className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-accent-100/70 px-2.5 py-1 text-xs font-bold text-accent-600">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {score.overallScore.toFixed(1)} / 100 • Rank #{score.rankPosition}
                </span>
              </div>
            ) : (
              <Badge variant="brand">New Verified</Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Match Reasons */}
          {matchReasons.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {matchReasons.map((reason) => (
                <span
                  key={reason}
                  className="inline-flex items-center rounded-md bg-brand-50 border border-brand-700/15 px-2 py-0.5 text-[11px] font-semibold text-brand-900"
                >
                  {reason}
                </span>
              ))}
            </div>
          )}

          {/* 2-line bio excerpt */}
          <p className="text-xs sm:text-sm text-text-secondary line-clamp-2 leading-relaxed">
            {tutor.bio}
          </p>

          {/* Subjects */}
          <div className="flex flex-wrap gap-1.5">
            {uniqueSubjectIds.slice(0, 4).map((subId) => {
              const subj = subjectMap.get(subId);
              const currCode = subj ? curriculumMap.get(subj.curriculumId)?.code : undefined;
              return (
                <span
                  key={subId}
                  className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-surface-canvas px-2 py-1 text-[11px] font-medium text-text-primary"
                >
                  <BookOpen className="h-3 w-3 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>
                    {subj ? subj.name : subId}
                    {currCode ? ` (${currCode})` : ''}
                  </span>
                </span>
              );
            })}
            {uniqueSubjectIds.length > 4 && (
              <span className="inline-flex items-center rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-text-secondary">
                +{uniqueSubjectIds.length - 4} more
              </span>
            )}
          </div>

          {/* Service Areas */}
          {tutor.serviceAreas.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap text-xs text-text-secondary">
              <MapPin className="h-3.5 w-3.5 text-brand-700 shrink-0" aria-hidden="true" />
              {tutor.serviceAreas.map((area) => (
                <span
                  key={area}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-text-primary"
                >
                  {area}
                </span>
              ))}
            </div>
          )}
        </CardContent>
      </div>

      <CardFooter className="pt-3.5">
        <div>
          <p className="text-[11px] font-medium text-text-secondary">Hourly Rate</p>
          <p className="font-display text-base font-extrabold text-brand-900">
            {tutor.hourlyRateEtb} {BRAND_CONFIG.currencyCode}
            <span className="text-xs font-medium text-text-secondary">/hr</span>
          </p>
        </div>

        {onSelectTutor ? (
          <Button
            type="button"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            onClick={() => onSelectTutor(item)}
          >
            {actionLabel}
          </Button>
        ) : (
          <Link to={`/parent/tutors/${tutor.id}`}>
            <Button size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
              {actionLabel}
            </Button>
          </Link>
        )}
      </CardFooter>
    </Card>
  );
}
