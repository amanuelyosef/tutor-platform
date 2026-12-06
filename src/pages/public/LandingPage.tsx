import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  LineChart,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { curriculumService } from '@/services';
import type { Curriculum, GradeLevel, Subject } from '@/types/domain';

interface CurriculumCatalogEntry {
  curriculum: Curriculum;
  grades: GradeLevel[];
  subjects: Subject[];
}

const TRUST_PILLARS = [
  {
    code: 'FR-013 • FR-014',
    title: 'Admin-Verified Credentials',
    description:
      'Every tutor submits academic degrees and identity records for Admin review before appearing in parent search.',
    icon: ShieldCheck,
    accent: 'bg-emerald-50 text-status-verified',
  },
  {
    code: 'FR-026',
    title: 'Physical-First in Addis + Online',
    description:
      'Match with vetted tutors in Bole, Yeka, CMC, Old Airport, and beyond—or arrange link-based online sessions.',
    icon: MapPin,
    accent: 'bg-brand-100 text-brand-700',
  },
  {
    code: 'FR-027 – FR-032',
    title: 'Structured, Non-Clinical Progress',
    description:
      'Track topic mastery and educational engagement trends clearly—explicitly separated from clinical diagnoses.',
    icon: LineChart,
    accent: 'bg-blue-50 text-status-info',
  },
  {
    code: 'FR-006 • FR-045',
    title: 'Parent Control & Anti-Gaming Ranks',
    description:
      'Parents manage child profiles and safety oversight while Bayesian scoring prevents review volume manipulation.',
    icon: Award,
    accent: 'bg-accent-100 text-accent-600',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [catalog, setCatalog] = useState<CurriculumCatalogEntry[]>([]);
  const [activeCurriculumId, setActiveCurriculumId] = useState<string>('');
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadTaxonomies() {
      try {
        const curricula = await curriculumService.getCurricula(true);
        const entries = await Promise.all(
          curricula.map(async (curriculum) => {
            const [grades, subjects] = await Promise.all([
              curriculumService.getGradesByCurriculum(curriculum.id),
              curriculumService.getSubjectsByCurriculum(curriculum.id, true),
            ]);
            return { curriculum, grades, subjects };
          }),
        );

        if (active) {
          setCatalog(entries);
          if (entries.length > 0) {
            setActiveCurriculumId(entries[0].curriculum.id);
          }
        }
      } finally {
        if (active) {
          setLoadingCatalog(false);
        }
      }
    }

    loadTaxonomies();

    return () => {
      active = false;
    };
  }, []);

  const selectedEntry =
    catalog.find((entry) => entry.curriculum.id === activeCurriculumId) ?? catalog[0] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-surface-canvas text-text-primary">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 via-surface-canvas to-surface-canvas border-b border-border-subtle">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-6">
                <Badge variant="brand" icon={<Sparkles className="h-3.5 w-3.5" />}>
                  Built for K–12 Families in {BRAND_CONFIG.defaultCity}, {BRAND_CONFIG.market}
                </Badge>

                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-brand-900 leading-[1.15]">
                  Trusted, Verified Tutors for Cambridge &amp; Ethiopian National Students
                </h1>

                <p className="text-base sm:text-lg text-text-secondary max-w-2xl leading-relaxed">
                  {BRAND_CONFIG.tagline}. Connect with degree-verified home and online tutors
                  across Addis Ababa, monitor structured milestone reports, and keep K–12 learning
                  transparent and parent-guided.
                </p>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <Link to={user?.role === 'PARENT' ? '/parent/discover' : '/tutors'}>
                    <Button
                      size="lg"
                      fullWidth
                      rightIcon={<ArrowRight className="h-4 w-4" />}
                    >
                      Find a Tutor
                    </Button>
                  </Link>
                  <Link to="/register?role=TUTOR">
                    <Button variant="outline" size="lg" fullWidth>
                      Become a Tutor
                    </Button>
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center sm:justify-start px-3 py-2 text-sm font-semibold text-brand-700 hover:text-brand-600 transition-colors"
                  >
                    Explore Interactive Demo →
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs sm:text-sm text-text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-status-verified" />
                    Admin-verified academic degrees
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-status-verified" />
                    Bole, Yeka, CMC &amp; Old Airport coverage
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-status-verified" />
                    Parent-managed student safety
                  </span>
                </div>
              </div>

              {/* Right Hero Preview Card (pure React/Tailwind) */}
              <div className="lg:col-span-5">
                <Card
                  padding="lg"
                  className="relative border-brand-700/15 shadow-lg bg-surface-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EEF2FF] text-[#3730A3] font-display font-bold text-base border border-[#3730A3]/20">
                        AK
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-display font-bold text-text-primary truncate">
                            Abebe Kebede
                          </p>
                          <Badge
                            variant="verified"
                            icon={<ShieldCheck className="h-3 w-3" />}
                          >
                            Verified
                          </Badge>
                        </div>
                        <p className="text-xs text-text-secondary mt-0.5 truncate">
                          MSc Physics • Addis Ababa University
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-accent-100 px-2 py-1 text-xs font-bold text-accent-600">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        Rank #1
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <Badge variant="brand">Cambridge IGCSE Physics</Badge>
                    <Badge variant="neutral">Mathematics</Badge>
                    <Badge variant="info">Home &amp; Online</Badge>
                  </div>

                  <div className="mt-4 rounded-xl bg-surface-canvas border border-border-subtle p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-text-secondary">
                        Student Progress Trend (4 Lessons)
                      </span>
                      <span className="font-semibold text-status-verified">+18% Mastery</span>
                    </div>
                    {/* Lightweight inline SVG progress spark indicator */}
                    <svg
                      viewBox="0 0 240 44"
                      className="w-full h-11 overflow-visible"
                      role="img"
                      aria-label="Sample student progress improvement chart"
                    >
                      <defs>
                        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0F4C5C" stopOpacity="0.18" />
                          <stop offset="100%" stopColor="#0F4C5C" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 4 36 L 62 30 L 122 22 L 180 14 L 236 6 L 236 42 L 4 42 Z"
                        fill="url(#sparkFill)"
                      />
                      <polyline
                        fill="none"
                        stroke="#0F4C5C"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points="4,36 62,30 122,22 180,14 236,6"
                      />
                      <circle cx="4" cy="36" r="3.5" fill="#0F4C5C" />
                      <circle cx="62" cy="30" r="3.5" fill="#0F4C5C" />
                      <circle cx="122" cy="22" r="3.5" fill="#0F4C5C" />
                      <circle cx="180" cy="14" r="3.5" fill="#0F4C5C" />
                      <circle cx="236" cy="6" r="4" fill="#059669" />
                    </svg>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-border-subtle flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="flex items-center gap-1.5 text-text-secondary min-w-0">
                      <MapPin className="h-4 w-4 text-brand-700 shrink-0" />
                      <span className="truncate">Bole, CMC &amp; Yeka</span>
                    </div>
                    <div className="font-display font-bold text-brand-900 shrink-0">
                      850 {BRAND_CONFIG.currencyCode}/hr
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Curriculum Explorer Strip */}
        <section id="curricula" className="py-12 sm:py-16 bg-surface-card border-b border-border-subtle">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-700 mb-2">
                  <BookOpen className="h-4 w-4" />
                  <span>Data-Driven K–12 Taxonomy</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
                  Explore Supported Curricula &amp; Subjects
                </h2>
                <p className="text-sm sm:text-base text-text-secondary mt-1.5 max-w-2xl">
                  Loaded dynamically from the curriculum catalog—supporting both international and
                  national school tracks in {BRAND_CONFIG.market}, extensible to IB and American systems.
                </p>
              </div>

              {/* Curriculum Toggle Pills */}
              {!loadingCatalog && catalog.length > 0 && (
                <div
                  role="tablist"
                  aria-label="Curriculum selector"
                  className="inline-flex flex-wrap rounded-xl bg-surface-canvas p-1 border border-border-subtle self-start"
                >
                  {catalog.map(({ curriculum }) => {
                    const isSelected = selectedEntry?.curriculum.id === curriculum.id;
                    return (
                      <button
                        key={curriculum.id}
                        role="tab"
                        aria-selected={isSelected}
                        type="button"
                        onClick={() => setActiveCurriculumId(curriculum.id)}
                        className={cn(
                          'rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
                          isSelected
                            ? 'bg-brand-700 text-white shadow-xs'
                            : 'text-text-secondary hover:text-text-primary',
                        )}
                      >
                        {curriculum.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {loadingCatalog ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-48 w-full" />
              </div>
            ) : selectedEntry ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-5 bg-surface-canvas/70">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="font-display text-base font-bold text-brand-900">
                      Grade &amp; Exam Stages
                    </h3>
                    <Badge variant="brand">{selectedEntry.grades.length} Stages</Badge>
                  </div>
                  <p className="text-xs text-text-secondary mb-4">
                    {selectedEntry.curriculum.description}
                  </p>
                  <ol className="space-y-2">
                    {selectedEntry.grades.map((grade) => (
                      <li
                        key={grade.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-surface-card border border-border-subtle px-3 py-2 text-sm"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                            {grade.sortOrder}
                          </span>
                          <span className="font-medium text-text-primary truncate">
                            {grade.name}
                          </span>
                        </span>
                        <span className="text-[11px] font-medium text-text-secondary shrink-0 capitalize">
                          {grade.educationLevel.replace('_', ' ').toLowerCase()}
                        </span>
                      </li>
                    ))}
                  </ol>
                </Card>

                <Card className="lg:col-span-7 bg-surface-canvas/70">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="font-display text-base font-bold text-brand-900">
                      Available Subjects ({selectedEntry.curriculum.code})
                    </h3>
                    <Badge variant="verified">{selectedEntry.subjects.length} Active Subjects</Badge>
                  </div>
                  <p className="text-xs text-text-secondary mb-4">
                    Tutors map subject expertise to exact grade bands during onboarding so parents
                    receive accurate matches.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedEntry.subjects.map((subject) => (
                      <div
                        key={subject.id}
                        className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-card px-3.5 py-2 text-sm font-medium text-text-primary"
                      >
                        <GraduationCap className="h-4 w-4 text-brand-700 shrink-0" />
                        <span>{subject.name}</span>
                        <span className="text-[11px] text-text-secondary bg-slate-100 px-1.5 py-0.5 rounded">
                          {subject.category}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            ) : null}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-12 sm:py-16 border-b border-border-subtle">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
                Built for Clarity Across Parents, Tutors &amp; Students
              </h2>
              <p className="text-sm sm:text-base text-text-secondary mt-2">
                Three structured steps from family profile setup to verified progress tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <Card>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white font-display font-bold text-sm mb-3">
                  1
                </div>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Create Parent &amp; Child Profiles
                </h3>
                <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                  Add one or more K–12 students with curriculum, grade, school, and subjects—either
                  parent-managed or with supervised student login.
                </p>
              </Card>

              <Card>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white font-display font-bold text-sm mb-3">
                  2
                </div>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Match with Verified Addis Tutors
                </h3>
                <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                  Filter strictly admin-verified tutors by curriculum, subject, sub-city, rate in{' '}
                  {BRAND_CONFIG.currencyCode}, and physical or online availability.
                </p>
              </Card>

              <Card>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white font-display font-bold text-sm mb-3">
                  3
                </div>
                <h3 className="font-display font-bold text-base text-text-primary">
                  Track Milestones &amp; Verified Feedback
                </h3>
                <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                  Review structured progress reports after lessons and submit verified evaluations
                  that feed an anti-gaming Bayesian tutor ranking.
                </p>
              </Card>
            </div>
          </div>
        </section>

        {/* Trust & Child-Safety Pillar Grid */}
        <section id="safety" className="py-12 sm:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-8">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-status-verified mb-2">
                <Users className="h-4 w-4" />
                <span>Safeguarding &amp; Quality Governance</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary">
                Trust &amp; Child-Safety Guardrails
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {TRUST_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <Card key={pillar.title} className="flex flex-col justify-between">
                    <div>
                      <div
                        className={cn(
                          'inline-flex h-10 w-10 items-center justify-center rounded-xl mb-3',
                          pillar.accent,
                        )}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="font-display text-base font-bold text-text-primary">
                        {pillar.title}
                      </h3>
                      <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
                        {pillar.description}
                      </p>
                    </div>
                    <p className="mt-4 pt-3 border-t border-border-subtle text-[11px] font-semibold text-text-secondary">
                      SRS Alignment: {pillar.code}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-subtle bg-surface-card py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-secondary">
          <p>
            <strong className="text-text-primary">{BRAND_CONFIG.fullName}</strong> • K–12 Home &amp;
            Online Tutoring ({BRAND_CONFIG.defaultCity}, {BRAND_CONFIG.market})
          </p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-brand-700 font-medium">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-brand-700 font-medium">
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
