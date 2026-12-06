import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { BRAND_CONFIG } from '@/config/brand';
import type { Curriculum, Subject } from '@/types/domain';
import { HOME_IMAGES } from './homeAssets';

export interface HeroCurriculumOption {
  curriculum: Curriculum;
  subjects: Subject[];
}

export interface HeroSectionProps {
  catalog: HeroCurriculumOption[];
  locations: string[];
  isParentSignedIn: boolean;
}

export function HeroSection({ catalog, locations, isParentSignedIn }: HeroSectionProps) {
  const navigate = useNavigate();
  const [selectedCurriculumId, setSelectedCurriculumId] = useState('');
  const [selectedSubjectValue, setSelectedSubjectValue] = useState('');
  const [selectedLocationOrMode, setSelectedLocationOrMode] = useState('');

  const findTutorsBase = isParentSignedIn ? '/parent/discover' : '/tutors';

  const subjectOptions = useMemo(() => {
    if (selectedCurriculumId) {
      const match = catalog.find((item) => item.curriculum.id === selectedCurriculumId);
      return (match?.subjects ?? []).map((subj) => ({
        value: `${subj.curriculumId}::${subj.id}`,
        label: subj.name,
      }));
    }

    return catalog.flatMap(({ curriculum, subjects }) =>
      subjects.map((subj) => ({
        value: `${curriculum.id}::${subj.id}`,
        label: `${subj.name} (${curriculum.code === 'CAMBRIDGE' ? 'Cambridge' : 'National'})`,
      })),
    );
  }, [catalog, selectedCurriculumId]);

  function handleCurriculumChange(nextCurriculumId: string) {
    setSelectedCurriculumId(nextCurriculumId);
    setSelectedSubjectValue('');
  }

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();

    let effectiveCurriculumId = selectedCurriculumId;
    if (selectedSubjectValue) {
      const [subjCurriculumId, subjId] = selectedSubjectValue.split('::');
      if (subjId) params.set('subjectId', subjId);
      if (!effectiveCurriculumId && subjCurriculumId) {
        effectiveCurriculumId = subjCurriculumId;
      }
    }

    if (effectiveCurriculumId) {
      params.set('curriculumId', effectiveCurriculumId);
    }

    if (selectedLocationOrMode === 'ONLINE') {
      params.set('deliveryMode', 'ONLINE');
    } else if (selectedLocationOrMode) {
      params.set('subCity', selectedLocationOrMode);
    }

    const query = params.toString();
    navigate(query ? `${findTutorsBase}?${query}` : findTutorsBase);
  }

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-surface-warm via-surface-warm/70 to-surface-card border-b border-border-subtle">
      {/* Soft classic ambient accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 h-[28rem] w-[28rem] rounded-full bg-brand-100/60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-accent-100/50 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Editorial Copy */}
          <div className="lg:col-span-6 space-y-6">
            <div
              className="animate-bp-fade-up inline-flex items-center gap-2 rounded-full border border-brand-700/15 bg-surface-card/90 px-3.5 py-1.5 text-xs font-semibold text-brand-900 shadow-2xs"
              style={{ animationDelay: '0ms' }}
            >
              <span className="h-2 w-2 rounded-full bg-status-verified" aria-hidden="true" />
              <span>
                Trusted by K–12 Families in {BRAND_CONFIG.defaultCity}
              </span>
            </div>

            <h1
              className="animate-bp-fade-up font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-brand-900 leading-[1.12]"
              style={{ animationDelay: '80ms' }}
            >
              Help Your Child Learn With{' '}
              <span className="text-brand-700">Calm Confidence</span>
            </h1>

            <p
              className="animate-bp-fade-up text-base sm:text-lg text-text-secondary max-w-xl leading-relaxed"
              style={{ animationDelay: '160ms' }}
            >
              Match your child with degree-verified home and online tutors across{' '}
              {BRAND_CONFIG.defaultCity}—and follow every weekly milestone with clarity and peace of
              mind.
            </p>

            <div
              className="animate-bp-fade-up flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1"
              style={{ animationDelay: '240ms' }}
            >
              <Link to={findTutorsBase}>
                <Button
                  size="lg"
                  fullWidth
                  className="h-12 px-6 shadow-sm"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Find a Verified Tutor
                </Button>
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-xl px-5 h-12 text-sm font-semibold text-brand-900 hover:bg-brand-100/60 transition-colors"
              >
                See How It Works
              </a>
            </div>

            <div
              className="animate-bp-fade-up flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-1 text-xs sm:text-sm text-text-secondary"
              style={{ animationDelay: '300ms' }}
            >
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-status-verified shrink-0" aria-hidden="true" />
                Verified academic degrees
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-status-verified shrink-0" aria-hidden="true" />
                In-home &amp; online flexibility
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-status-verified shrink-0" aria-hidden="true" />
                Clear weekly progress
              </span>
            </div>
          </div>

          {/* Right Framed Editorial Image + 2 Restrained Floating Accents */}
          <div
            className="lg:col-span-6 animate-bp-fade-up"
            style={{ animationDelay: '180ms' }}
          >
            <div className="relative mx-auto max-w-xl lg:max-w-none">
              <div className="relative overflow-hidden rounded-3xl border border-brand-900/10 bg-surface-warm-alt shadow-xl aspect-[4/3]">
                <img
                  src={HOME_IMAGES.hero.src}
                  alt={HOME_IMAGES.hero.alt}
                  className="h-full w-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-brand-900/30 via-transparent to-transparent"
                />
              </div>

              {/* Floating Top-Left Verification Pill */}
              <div className="animate-bp-float-slow absolute -top-3 left-3 sm:top-5 sm:-left-5 rounded-2xl border border-border-subtle bg-surface-card/95 backdrop-blur-sm px-3.5 py-2.5 shadow-lg flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-status-verified">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-xs font-bold text-brand-900 leading-tight">
                    100% Degree-Checked
                  </p>
                  <p className="text-[11px] text-text-secondary leading-tight mt-0.5">
                    Every tutor reviewed by Admin
                  </p>
                </div>
              </div>

              {/* Floating Bottom-Left Milestone Card */}
              <div className="animate-bp-float-delayed hidden sm:flex absolute -bottom-4 right-5 rounded-2xl border border-border-subtle bg-surface-card/95 backdrop-blur-sm px-4 py-3 shadow-lg items-center gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs font-bold text-brand-900">
                      Topic Mastery
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-status-verified">
                      +18%
                    </span>
                  </div>
                  <p className="text-[11px] text-text-secondary mt-0.5">
                    Structured updates after every lesson
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Single-Row Quick-Finder Bar */}
        <form
          onSubmit={handleQuickSearch}
          aria-label="Quick tutor finder"
          className="animate-bp-fade-up mt-10 lg:mt-14 rounded-2xl border border-border-subtle bg-surface-card p-3 sm:p-4 shadow-md"
          style={{ animationDelay: '320ms' }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="hero-curriculum"
                className="block text-[11px] font-semibold uppercase tracking-wider text-text-secondary px-1"
              >
                Curriculum
              </label>
              <select
                id="hero-curriculum"
                value={selectedCurriculumId}
                onChange={(e) => handleCurriculumChange(e.target.value)}
                className="w-full h-11 rounded-xl border border-border-subtle bg-surface-canvas px-3 text-sm text-text-primary focus:border-brand-700 focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-brand-700/15 transition-colors"
              >
                <option value="">All Curricula</option>
                {catalog.map(({ curriculum }) => (
                  <option key={curriculum.id} value={curriculum.id}>
                    {curriculum.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-4 space-y-1">
              <label
                htmlFor="hero-subject"
                className="block text-[11px] font-semibold uppercase tracking-wider text-text-secondary px-1"
              >
                Subject
              </label>
              <select
                id="hero-subject"
                value={selectedSubjectValue}
                onChange={(e) => setSelectedSubjectValue(e.target.value)}
                className="w-full h-11 rounded-xl border border-border-subtle bg-surface-canvas px-3 text-sm text-text-primary focus:border-brand-700 focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-brand-700/15 transition-colors"
              >
                <option value="">Any Subject</option>
                {subjectOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 space-y-1">
              <label
                htmlFor="hero-location"
                className="block text-[11px] font-semibold uppercase tracking-wider text-text-secondary px-1"
              >
                Neighborhood or Online
              </label>
              <select
                id="hero-location"
                value={selectedLocationOrMode}
                onChange={(e) => setSelectedLocationOrMode(e.target.value)}
                className="w-full h-11 rounded-xl border border-border-subtle bg-surface-canvas px-3 text-sm text-text-primary focus:border-brand-700 focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-brand-700/15 transition-colors"
              >
                <option value="">Any Area / Home &amp; Online</option>
                <option value="ONLINE">Online Lessons</option>
                {locations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <Button
                type="submit"
                size="lg"
                fullWidth
                className="h-11 rounded-xl"
                leftIcon={<Search className="h-4 w-4" />}
              >
                Search
              </Button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
