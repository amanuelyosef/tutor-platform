import { Link } from 'react-router-dom';
import { ArrowRight, Quote } from 'lucide-react';
import { BRAND_CONFIG } from '@/config/brand';
import { PARENT_STORIES } from './homeAssets';
import { ScrollReveal } from './ScrollReveal';

export interface StoriesAndCtaSectionProps {
  isParentSignedIn: boolean;
}

export function StoriesAndCtaSection({ isParentSignedIn }: StoriesAndCtaSectionProps) {
  const findTutorsPath = isParentSignedIn ? '/parent/discover' : '/tutors';

  return (
    <>
      {/* Uplifting Parent Stories */}
      <section id="stories" className="py-16 sm:py-20 bg-surface-warm border-b border-border-subtle">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-12">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                Parent Stories
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-brand-900">
                Calmer Study Evenings for Families
              </h2>
              <p className="text-sm sm:text-base text-text-secondary">
                Representative parent outcomes across {BRAND_CONFIG.defaultCity} home and online
                tutoring.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PARENT_STORIES.map((story, idx) => (
              <ScrollReveal key={story.id} delayMs={idx * 90}>
                <article className="flex flex-col justify-between h-full rounded-3xl border border-border-subtle bg-surface-card p-6 sm:p-7 shadow-2xs">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-brand-50 border border-brand-700/15 px-3 py-1 text-[11px] font-semibold text-brand-900">
                        {story.outcome}
                      </span>
                      <Quote className="h-5 w-5 text-brand-700/25 shrink-0" aria-hidden="true" />
                    </div>

                    <p className="text-sm text-text-secondary leading-relaxed">
                      &ldquo;{story.quote}&rdquo;
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-border-subtle flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-900 font-display text-xs font-bold">
                      {story.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-brand-900 truncate">
                        {story.parentName}
                      </p>
                      <p className="text-xs text-text-secondary truncate">
                        {story.neighborhood} • {story.studentTrack}
                      </p>
                    </div>
                  </div>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* Classic Parent CTA Banner + Discreet Tutor Path */}
      <section className="py-14 sm:py-16 bg-surface-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5">
          <ScrollReveal>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-900 to-brand-700 px-6 py-10 sm:px-12 sm:py-14 text-white shadow-lg">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-16 h-72 w-72 rounded-full bg-accent-500/20 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-white/10 blur-3xl"
              />

              <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                <div className="space-y-3 max-w-2xl">
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Start With Confidence
                  </p>
                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                    Give Your Child a Brighter Term Ahead
                  </h2>
                  <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                    Explore verified tutors in {BRAND_CONFIG.defaultCity} with clear hourly rates in{' '}
                    {BRAND_CONFIG.currencyCode}—no upfront fees to browse profiles.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                  <Link
                    to={findTutorsPath}
                    className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-white text-brand-900 font-semibold text-sm shadow-sm hover:bg-surface-warm transition-colors whitespace-nowrap"
                  >
                    <span>Find a Verified Tutor</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                  {!isParentSignedIn && (
                    <Link
                      to="/register?role=PARENT"
                      className="inline-flex items-center justify-center h-12 px-6 rounded-xl border border-white/35 bg-transparent text-white font-semibold text-sm hover:bg-white/10 transition-colors whitespace-nowrap"
                    >
                      Create Parent Account
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* Discreet Secondary Tutor Strip */}
          <ScrollReveal delayMs={80}>
            <div className="rounded-2xl border border-border-subtle bg-surface-warm/70 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <p className="text-sm text-text-secondary">
                <strong className="font-semibold text-brand-900">
                  Are you a qualified educator in {BRAND_CONFIG.defaultCity}?
                </strong>{' '}
                Join our admin-verified network to connect with committed K–12 families.
              </p>
              <Link
                to="/register?role=TUTOR"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900 transition-colors shrink-0"
              >
                <span>Apply to Teach</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </>
  );
}
