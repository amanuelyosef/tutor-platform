import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react';
import { TutorCard } from '@/components/parent/TutorCard';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { curriculumService, studentService, tutorService } from '@/services';
import type { StudentWithAccountInfo } from '@/services/interfaces/studentService';
import type { TutorDiscoveryItem, TutorSearchFilters } from '@/services/interfaces/tutorService';
import type { Curriculum, DeliveryMode, GradeLevel, Subject } from '@/types/domain';

const DAY_FILTER_OPTIONS = [
  { value: '', label: 'Any Day' },
  { value: '1', label: 'Monday' },
  { value: '2', label: 'Tuesday' },
  { value: '3', label: 'Wednesday' },
  { value: '4', label: 'Thursday' },
  { value: '5', label: 'Friday' },
  { value: '6', label: 'Saturday' },
  { value: '0', label: 'Sunday' },
];

const EXPERIENCE_OPTIONS = [
  { value: '', label: 'Any Experience' },
  { value: '2', label: '2+ Years' },
  { value: '4', label: '4+ Years' },
  { value: '6', label: '6+ Years' },
];

const SORT_OPTIONS: Array<{ value: NonNullable<TutorSearchFilters['sortBy']>; label: string }> = [
  { value: 'RECOMMENDED', label: 'Recommended Fit' },
  { value: 'HIGHEST_SCORE', label: 'Highest Score' },
  { value: 'LOWEST_RATE', label: 'Lowest Rate (ETB)' },
  { value: 'MOST_EXPERIENCED', label: 'Most Experienced' },
];

const DELIVERY_MODES: Array<{ value: DeliveryMode | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'PHYSICAL', label: 'Physical' },
  { value: 'ONLINE', label: 'Online' },
  { value: 'BOTH', label: 'Both' },
];

function parseDeliveryModeParam(value: string | null): DeliveryMode | 'ALL' {
  if (value === 'PHYSICAL' || value === 'ONLINE' || value === 'BOTH') {
    return value;
  }
  return 'ALL';
}

export interface TutorDiscoveryWorkspaceProps {
  mode: 'public' | 'parent';
  onSelectTutor?: (item: TutorDiscoveryItem) => void;
  actionLabel?: string;
}

/**
 * Shared verified-tutor discovery workspace for both guests (`/tutors`) and
 * signed-in parents (`/parent/discover`).
 */
export function TutorDiscoveryWorkspace({
  mode,
  onSelectTutor,
  actionLabel,
}: TutorDiscoveryWorkspaceProps) {
  const { user, dataVersion } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isParentPortal = mode === 'parent';
  const canLoadParentChildren = isParentPortal && user?.role === 'PARENT';

  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingResults, setLoadingResults] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [children, setChildren] = useState<StudentWithAccountInfo[]>([]);
  const [curricula, setCurricula] = useState<Curriculum[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [curriculumMap, setCurriculumMap] = useState<Map<string, Curriculum>>(new Map());
  const [gradeMap, setGradeMap] = useState<Map<string, GradeLevel>>(new Map());
  const [subjectMap, setSubjectMap] = useState<Map<string, Subject>>(new Map());

  const [cascadeGrades, setCascadeGrades] = useState<GradeLevel[]>([]);
  const [cascadeSubjects, setCascadeSubjects] = useState<Subject[]>([]);

  // Filter state (hydrated from URL query parameters for Home Page deep-links)
  const initialSearchParamsString = searchParams.toString();
  const lastSearchParamsRef = useRef<string>(initialSearchParamsString);

  const [selectedChildId, setSelectedChildId] = useState<string>(
    () => (canLoadParentChildren ? searchParams.get('childId') ?? '' : ''),
  );
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') ?? '');
  const [curriculumId, setCurriculumId] = useState(() => searchParams.get('curriculumId') ?? '');
  const [gradeId, setGradeId] = useState(() => searchParams.get('gradeId') ?? '');
  const [subjectId, setSubjectId] = useState(() => searchParams.get('subjectId') ?? '');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode | 'ALL'>(() =>
    parseDeliveryModeParam(searchParams.get('deliveryMode')),
  );
  const [subCity, setSubCity] = useState(() => searchParams.get('subCity') ?? '');
  const [maxRateSlider, setMaxRateSlider] = useState(2000);
  const [minYearsExperience, setMinYearsExperience] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState('');
  const [sortBy, setSortBy] = useState<NonNullable<TutorSearchFilters['sortBy']>>('RECOMMENDED');

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [results, setResults] = useState<TutorDiscoveryItem[]>([]);

  // Hydrate taxonomy catalog (publicly readable) + parent children when in parent portal
  useEffect(() => {
    if (isParentPortal && !user) return;
    let active = true;

    async function hydrateCatalog() {
      setLoadingCatalog(true);
      setLoadError(null);
      try {
        const [studentList, activeCurricula, allCurricula, allLocations] = await Promise.all([
          canLoadParentChildren && user
            ? studentService.getStudentsByParentUserId(user.id)
            : Promise.resolve([]),
          curriculumService.getCurricula(true),
          curriculumService.getCurricula(false),
          curriculumService.getLocations(),
        ]);

        const cMap = new Map<string, Curriculum>(allCurricula.map((c) => [c.id, c]));
        const gMap = new Map<string, GradeLevel>();
        const sMap = new Map<string, Subject>();

        await Promise.all(
          allCurricula.map(async (curr) => {
            const [grades, subjects] = await Promise.all([
              curriculumService.getGradesByCurriculum(curr.id),
              curriculumService.getSubjectsByCurriculum(curr.id, false),
            ]);
            grades.forEach((g) => gMap.set(g.id, g));
            subjects.forEach((s) => sMap.set(s.id, s));
          }),
        );

        if (!active) return;
        setChildren(studentList);
        setCurricula(activeCurricula);
        setLocations(allLocations);
        setCurriculumMap(cMap);
        setGradeMap(gMap);
        setSubjectMap(sMap);
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load tutor catalog.');
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }

    hydrateCatalog();
    return () => {
      active = false;
    };
  }, [isParentPortal, canLoadParentChildren, user, dataVersion]);

  // Sync ?childId= query parameter once children are loaded
  const urlChildId = canLoadParentChildren ? searchParams.get('childId') ?? '' : '';
  const searchParamsKey = searchParams.toString();

  // Sync deep-link query params when navigating between filtered discovery links
  useEffect(() => {
    if (searchParamsKey === lastSearchParamsRef.current) return;
    lastSearchParamsRef.current = searchParamsKey;
    if (urlChildId) return;

    setSearchQuery(searchParams.get('q') ?? '');
    setCurriculumId(searchParams.get('curriculumId') ?? '');
    setGradeId(searchParams.get('gradeId') ?? '');
    setSubjectId(searchParams.get('subjectId') ?? '');
    setDeliveryMode(parseDeliveryModeParam(searchParams.get('deliveryMode')));
    setSubCity(searchParams.get('subCity') ?? '');
  }, [searchParamsKey, searchParams, urlChildId]);

  // If ?subjectId= was supplied without ?curriculumId=, infer curriculum once catalog is ready
  useEffect(() => {
    if (loadingCatalog || !subjectId || curriculumId) return;
    const matchedSubject = subjectMap.get(subjectId);
    if (matchedSubject) {
      setCurriculumId(matchedSubject.curriculumId);
    }
  }, [loadingCatalog, subjectId, curriculumId, subjectMap]);

  useEffect(() => {
    if (!canLoadParentChildren || loadingCatalog) return;
    if (!urlChildId) {
      setSelectedChildId((prev) => {
        if (prev) {
          setCurriculumId('');
          setGradeId('');
          setSubjectId('');
        }
        return '';
      });
      return;
    }

    const matchedChild = children.find((item) => item.student.id === urlChildId);
    if (matchedChild) {
      setSelectedChildId(matchedChild.student.id);
      setCurriculumId(matchedChild.student.curriculumId);
      setGradeId(matchedChild.student.gradeId);
      setSubjectId('');
    }
  }, [canLoadParentChildren, urlChildId, children, loadingCatalog]);

  // Cascade grade & subject dropdowns when curriculumId changes
  useEffect(() => {
    if (!curriculumId) {
      setCascadeGrades([]);
      setCascadeSubjects([]);
      return;
    }

    let active = true;
    async function loadCurriculumFilters() {
      const [grades, subjects] = await Promise.all([
        curriculumService.getGradesByCurriculum(curriculumId),
        curriculumService.getSubjectsByCurriculum(curriculumId, true),
      ]);
      if (!active) return;
      setCascadeGrades(grades);
      setCascadeSubjects(subjects);
    }

    loadCurriculumFilters();
    return () => {
      active = false;
    };
  }, [curriculumId]);

  const runSearch = useCallback(async () => {
    if (isParentPortal && !user) return;
    setLoadingResults(true);
    setLoadError(null);
    try {
      const filters: TutorSearchFilters = {
        searchQuery: searchQuery.trim() || undefined,
        curriculumId: curriculumId || undefined,
        gradeId: gradeId || undefined,
        subjectId: subjectId || undefined,
        deliveryMode,
        subCity: subCity || undefined,
        maxHourlyRateEtb: maxRateSlider < 2000 ? maxRateSlider : undefined,
        minYearsExperience: minYearsExperience ? Number(minYearsExperience) : undefined,
        dayOfWeek: dayOfWeek !== '' ? Number(dayOfWeek) : undefined,
        childId: canLoadParentChildren && selectedChildId ? selectedChildId : undefined,
        sortBy,
      };
      const parentUserId = canLoadParentChildren && user ? user.id : undefined;
      const items = await tutorService.searchVerifiedTutors(filters, parentUserId);
      setResults(items);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load verified tutors.');
    } finally {
      setLoadingResults(false);
    }
  }, [
    isParentPortal,
    canLoadParentChildren,
    user,
    searchQuery,
    curriculumId,
    gradeId,
    subjectId,
    deliveryMode,
    subCity,
    maxRateSlider,
    minYearsExperience,
    dayOfWeek,
    selectedChildId,
    sortBy,
  ]);

  useEffect(() => {
    if (!loadingCatalog) {
      runSearch();
    }
  }, [loadingCatalog, runSearch, dataVersion]);

  function handleSelectChildPill(childId: string) {
    if (!childId) {
      setSelectedChildId('');
      setCurriculumId('');
      setGradeId('');
      setSubjectId('');
      setSearchParams({}, { replace: true });
      return;
    }

    const matched = children.find((c) => c.student.id === childId);
    if (!matched) return;
    setSelectedChildId(matched.student.id);
    setCurriculumId(matched.student.curriculumId);
    setGradeId(matched.student.gradeId);
    setSubjectId('');
    setSearchParams({ childId: matched.student.id }, { replace: true });
  }

  function handleCurriculumSelect(nextCurrId: string) {
    setCurriculumId(nextCurrId);
    setGradeId('');
    setSubjectId('');
  }

  function handleResetFilters() {
    setSelectedChildId('');
    setSearchQuery('');
    setCurriculumId('');
    setGradeId('');
    setSubjectId('');
    setDeliveryMode('ALL');
    setSubCity('');
    setMaxRateSlider(2000);
    setMinYearsExperience('');
    setDayOfWeek('');
    setSortBy('RECOMMENDED');
    lastSearchParamsRef.current = '';
    setSearchParams({}, { replace: true });
  }

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (curriculumId) count += 1;
    if (gradeId) count += 1;
    if (subjectId) count += 1;
    if (deliveryMode !== 'ALL') count += 1;
    if (subCity) count += 1;
    if (maxRateSlider < 2000) count += 1;
    if (minYearsExperience) count += 1;
    if (dayOfWeek !== '') count += 1;
    return count;
  }, [
    curriculumId,
    gradeId,
    subjectId,
    deliveryMode,
    subCity,
    maxRateSlider,
    minYearsExperience,
    dayOfWeek,
  ]);

  const filterFormBody = (
    <div className="space-y-4">
      <Select
        label="Curriculum"
        value={curriculumId}
        onChange={(e) => handleCurriculumSelect(e.target.value)}
        options={[
          { value: '', label: 'All Curricula' },
          ...curricula.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` })),
        ]}
      />

      <Select
        label="Grade / Stage"
        value={gradeId}
        onChange={(e) => setGradeId(e.target.value)}
        disabled={!curriculumId}
        options={[
          { value: '', label: curriculumId ? 'All Grade Stages' : 'Select curriculum first' },
          ...cascadeGrades.map((g) => ({ value: g.id, label: g.name })),
        ]}
      />

      <Select
        label="Subject"
        value={subjectId}
        onChange={(e) => setSubjectId(e.target.value)}
        disabled={!curriculumId}
        options={[
          { value: '', label: curriculumId ? 'All Subjects' : 'Select curriculum first' },
          ...cascadeSubjects.map((s) => ({ value: s.id, label: s.name })),
        ]}
      />

      {/* Delivery Mode Segmented Buttons */}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-text-primary">Delivery Mode</label>
        <div className="grid grid-cols-2 gap-1.5">
          {DELIVERY_MODES.map((opt) => {
            const active = deliveryMode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDeliveryMode(opt.value)}
                aria-pressed={active}
                className={cn(
                  'rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
                  active
                    ? 'bg-brand-700 border-brand-700 text-white'
                    : 'bg-surface-canvas border-border-subtle text-text-primary hover:bg-slate-100',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <Select
        label={`${BRAND_CONFIG.defaultCity} Sub-City`}
        value={subCity}
        onChange={(e) => setSubCity(e.target.value)}
        options={[
          { value: '', label: 'All Service Areas' },
          ...locations.map((loc) => ({ value: loc, label: loc })),
        ]}
      />

      {/* Max Hourly Rate Slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-sm">
          <label htmlFor="max-rate-slider" className="font-medium text-text-primary">
            Max Hourly Rate
          </label>
          <span className="font-semibold text-brand-700 text-xs">
            {maxRateSlider >= 2000
              ? `2,000+ ${BRAND_CONFIG.currencyCode}/hr`
              : `${maxRateSlider} ${BRAND_CONFIG.currencyCode}/hr`}
          </span>
        </div>
        <input
          id="max-rate-slider"
          type="range"
          min={400}
          max={2000}
          step={50}
          value={maxRateSlider}
          onChange={(e) => setMaxRateSlider(Number(e.target.value))}
          className="w-full accent-brand-700 cursor-pointer"
        />
        <div className="flex justify-between text-[11px] text-text-secondary">
          <span>400 ETB</span>
          <span>2,000+ ETB</span>
        </div>
      </div>

      <Select
        label="Minimum Experience"
        value={minYearsExperience}
        onChange={(e) => setMinYearsExperience(e.target.value)}
        options={EXPERIENCE_OPTIONS}
      />

      <Select
        label="Day Availability"
        value={dayOfWeek}
        onChange={(e) => setDayOfWeek(e.target.value)}
        options={DAY_FILTER_OPTIONS}
      />

      <Button
        type="button"
        variant="outline"
        size="sm"
        fullWidth
        leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
        onClick={handleResetFilters}
      >
        Reset Filters
      </Button>
    </div>
  );

  return (
    <div className="space-y-5">
      {loadError && (
        <Alert variant="danger" title="Unable to Load Tutors">
          {loadError}
        </Alert>
      )}

      {/* Top Discovery Strip */}
      {isParentPortal ? (
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-brand-700" aria-hidden="true" />
              <h2 className="font-display text-sm sm:text-base font-bold text-text-primary">
                Tailor Discovery to Your Child
              </h2>
            </div>
            <Badge variant="verified" icon={<ShieldCheck className="h-3 w-3" />}>
              Only Admin-verified tutors are shown (FR-014)
            </Badge>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => handleSelectChildPill('')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
                !selectedChildId
                  ? 'bg-brand-700 border-brand-700 text-white'
                  : 'bg-surface-canvas border-border-subtle text-text-primary hover:bg-slate-100',
              )}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              All Verified Tutors
            </button>

            {children.map(({ student }) => {
              const active = selectedChildId === student.id;
              const currCode = curriculumMap.get(student.curriculumId)?.code;
              const gradeName = gradeMap.get(student.gradeId)?.name;
              const shortTag =
                currCode === 'CAMBRIDGE' && gradeName?.includes('IGCSE')
                  ? 'IGCSE'
                  : gradeName?.split('(')[0].trim() || currCode || '';
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => handleSelectChildPill(student.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
                    active
                      ? 'bg-brand-700 border-brand-700 text-white'
                      : 'bg-surface-canvas border-border-subtle text-text-primary hover:bg-slate-100',
                  )}
                >
                  <span>
                    Match for {student.fullName.split(' ')[0]}
                    {shortTag ? ` (${shortTag})` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="h-4 w-4 text-brand-700 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm sm:text-base font-bold text-text-primary">
                Verified Tutors on {BRAND_CONFIG.shortName}
              </h2>
              <Badge variant="verified" icon={<ShieldCheck className="h-3 w-3" />}>
                Admin-Verified Only
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-text-secondary">
              {user?.role === 'PARENT'
                ? 'Select any tutor below to inspect their full profile and book a session.'
                : 'Browse available tutors by subject, curriculum, sub-city, and rate. Select any tutor to sign in and continue.'}
            </p>
          </div>
          {user?.role === 'PARENT' && (
            <Link to="/parent/discover" className="shrink-0">
              <Button variant="outline" size="sm">
                Match with My Children
              </Button>
            </Link>
          )}
        </div>
      )}

      {/* Main Discovery Split Layout */}
      <div className="flex flex-col lg:flex-row items-start gap-6">
        {/* Desktop Sticky Left Filter Sidebar */}
        <aside className="hidden lg:block w-72 shrink-0 sticky top-20">
          <Card padding="md">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-border-subtle">
              <h3 className="font-display text-sm font-bold text-text-primary flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-brand-700" aria-hidden="true" />
                Faceted Filters
              </h3>
              {activeFilterCount > 0 && <Badge variant="brand">{activeFilterCount} active</Badge>}
            </div>
            {filterFormBody}
          </Card>
        </aside>

        {/* Right Search + Results Area */}
        <div className="flex-1 min-w-0 w-full space-y-4">
          {/* Search + Sort + Mobile Filter Bar */}
          <Card padding="sm">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <Input
                  placeholder="Search verified tutors by name, subject, bio, or sub-city..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  leftAddon={<Search className="h-4 w-4 text-text-secondary" aria-hidden="true" />}
                />
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex-1 sm:w-48">
                  <Select
                    aria-label="Sort verified tutors"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as NonNullable<TutorSearchFilters['sortBy']>)
                    }
                    options={SORT_OPTIONS}
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="lg:hidden shrink-0 h-[42px]"
                  leftIcon={<SlidersHorizontal className="h-4 w-4" />}
                  onClick={() => setMobileFiltersOpen(true)}
                >
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </Button>
              </div>
            </div>
          </Card>

          {/* Results Count Header */}
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <p className="text-sm font-semibold text-text-primary">
              {loadingResults
                ? 'Searching verified tutors...'
                : `Showing ${results.length} verified ${results.length === 1 ? 'tutor' : 'tutors'}`}
            </p>
            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                Clear all filters
              </Button>
            )}
          </div>

          {/* Results Grid */}
          {loadingResults ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : results.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No verified tutors match these filters"
              description="Try widening your Addis Ababa sub-city, rate ceiling, or day availability filters to see more verified educators."
              action={
                <Button variant="outline" onClick={handleResetFilters}>
                  Clear Filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {results.map((item) => (
                <TutorCard
                  key={item.tutor.id}
                  item={item}
                  curriculumMap={curriculumMap}
                  subjectMap={subjectMap}
                  onSelectTutor={onSelectTutor}
                  actionLabel={actionLabel}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer Modal */}
      <Modal
        isOpen={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        size="md"
        title="Filter Verified Tutors"
        description="Narrow results by curriculum, grade, sub-city, ETB rate, and weekly availability."
        footer={
          <>
            <Button variant="outline" onClick={handleResetFilters}>
              Reset
            </Button>
            <Button onClick={() => setMobileFiltersOpen(false)}>
              Show {results.length} {results.length === 1 ? 'Tutor' : 'Tutors'}
            </Button>
          </>
        }
      >
        {filterFormBody}
      </Modal>
    </div>
  );
}
