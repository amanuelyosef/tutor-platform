import { Link } from 'react-router-dom';
import { ArrowRight, Home, Laptop, MapPin } from 'lucide-react';
import { BRAND_CONFIG } from '@/config/brand';
import { HOME_IMAGES } from './homeAssets';
import { ScrollReveal } from './ScrollReveal';

export interface LearningExperienceSectionProps {
  locations: string[];
  isParentSignedIn: boolean;
}

export function LearningExperienceSection({
  locations,
  isParentSignedIn,
}: LearningExperienceSectionProps) {
  const basePath = isParentSignedIn ? '/parent/discover' : '/tutors';

  return (
    <section className="py-16 sm:py-20 bg-surface-warm/70 border-b border-border-subtle">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              Flexible Formats
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-brand-900">
              Learning That Fits Your Family&apos;s Routine
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Choose calm one-on-one tutoring at your home table or flexible live sessions online.
            </p>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
          {/* In-Home Card */}
          <ScrollReveal delayMs={40}>
            <Link
              to={`${basePath}?deliveryMode=PHYSICAL`}
              className="group block h-full overflow-hidden rounded-3xl border border-border-subtle bg-surface-card shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md"
            >
              <div className="overflow-hidden aspect-[4/3] bg-surface-warm-alt">
                <img
                  src={HOME_IMAGES.inHome.src}
                  alt={HOME_IMAGES.inHome.alt}
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-6 sm:p-7 space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700">
                  <Home className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>In-Home Across {BRAND_CONFIG.defaultCity}</span>
                </div>
                <h3 className="font-display text-xl font-bold text-brand-900">
                  Focused Home Tutoring
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Skip city traffic with a vetted local educator who comes directly to your home for
                  steady, distraction-free study habits.
                </p>
                <span className="inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-brand-700 group-hover:text-brand-900">
                  Browse In-Home Tutors
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          </ScrollReveal>

          {/* Online Card */}
          <ScrollReveal delayMs={130}>
            <Link
              to={`${basePath}?deliveryMode=ONLINE`}
              className="group block h-full overflow-hidden rounded-3xl border border-border-subtle bg-surface-card shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md"
            >
              <div className="overflow-hidden aspect-[4/3] bg-surface-warm-alt">
                <img
                  src={HOME_IMAGES.online.src}
                  alt={HOME_IMAGES.online.alt}
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-6 sm:p-7 space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700">
                  <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live Interactive Sessions</span>
                </div>
                <h3 className="font-display text-xl font-bold text-brand-900">
                  Flexible Online Lessons
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Ideal for evening exam revision, past-paper coaching, and shared digital study
                  materials from any room in the house.
                </p>
                <span className="inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-brand-700 group-hover:text-brand-900">
                  Browse Online Tutors
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          </ScrollReveal>
        </div>

        {/* Clean Addis Ababa Sub-City Strip */}
        {locations.length > 0 && (
          <ScrollReveal delayMs={120}>
            <div className="rounded-2xl border border-border-subtle bg-surface-card px-5 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-display text-sm font-bold text-brand-900">
                    Explore by {BRAND_CONFIG.defaultCity} Neighborhood
                  </p>
                  <p className="text-xs text-text-secondary">
                    Select your area to see nearby verified tutors
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {locations.slice(0, 8).map((loc) => (
                  <Link
                    key={loc}
                    to={`${basePath}?subCity=${encodeURIComponent(loc)}`}
                    className="rounded-full border border-border-subtle bg-surface-canvas px-3.5 py-1.5 text-xs font-medium text-text-primary hover:border-brand-700 hover:bg-brand-50 hover:text-brand-900 transition-colors"
                  >
                    {loc}
                  </Link>
                ))}
              </div>
            </div>
          </ScrollReveal>
        )}
      </div>
    </section>
  );
}
