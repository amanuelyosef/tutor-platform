import { useState } from 'react';
import { Award, CheckCircle2, Lock, MessageSquareHeart, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ScrollReveal } from './ScrollReveal';

type PreviewTab = 'progress' | 'verified';

const SAMPLE_TOPICS = [
  { label: 'Kinematics & Motion', percent: 88, barClass: 'bg-brand-700' },
  { label: 'Algebraic Problem Solving', percent: 82, barClass: 'bg-brand-600' },
  { label: 'IGCSE Past-Paper Timing', percent: 76, barClass: 'bg-status-verified' },
];

export function ParentPreviewSection() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('progress');

  return (
    <section className="py-16 sm:py-20 bg-surface-card border-b border-border-subtle">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Calm Editorial Overview */}
          <ScrollReveal className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
                Parent Peace of Mind
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-brand-900">
                Always Know How Your Child Is Growing
              </h2>
              <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
                No wondering what happened during a lesson. Every parent sees clear academic
                milestones, verified tutor credentials, and calm communication in one place.
              </p>
            </div>

            <ul className="space-y-3 text-sm text-text-primary">
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 text-status-verified shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>Structured topic notes after every completed lesson</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 text-status-verified shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>Private phone &amp; home address protected until booking</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 text-status-verified shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>Optional supervised student login under parent control</span>
              </li>
            </ul>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-2xl border border-border-subtle bg-surface-warm px-4 py-3.5">
                <p className="font-display text-lg font-extrabold text-brand-900">100%</p>
                <p className="text-xs text-text-secondary mt-0.5">Degree-checked tutors</p>
              </div>
              <div className="rounded-2xl border border-border-subtle bg-surface-warm px-4 py-3.5">
                <p className="font-display text-lg font-extrabold text-brand-900">Weekly</p>
                <p className="text-xs text-text-secondary mt-0.5">Parent milestone notes</p>
              </div>
            </div>
          </ScrollReveal>

          {/* Right Clean 2-Tab Interactive Preview */}
          <ScrollReveal delayMs={100} className="lg:col-span-7">
            <div className="rounded-3xl border border-border-subtle bg-surface-warm p-5 sm:p-7 shadow-sm">
              {/* Tab Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-border-subtle">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                    Inside the Parent Portal
                  </p>
                  <p className="font-display text-base font-bold text-brand-900 mt-0.5">
                    Kidus T. • Cambridge IGCSE
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Parent portal preview tabs"
                  className="inline-flex rounded-xl bg-surface-card p-1 border border-border-subtle self-start sm:self-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'progress'}
                    onClick={() => setActiveTab('progress')}
                    className={cn(
                      'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      activeTab === 'progress'
                        ? 'bg-brand-700 text-white shadow-2xs'
                        : 'text-text-secondary hover:text-text-primary',
                    )}
                  >
                    Weekly Progress
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'verified'}
                    onClick={() => setActiveTab('verified')}
                    className={cn(
                      'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      activeTab === 'verified'
                        ? 'bg-brand-700 text-white shadow-2xs'
                        : 'text-text-secondary hover:text-text-primary',
                    )}
                  >
                    Verified Tutor File
                  </button>
                </div>
              </div>

              {/* Tab Content */}
              {activeTab === 'progress' ? (
                <div key="progress" className="animate-bp-panel-enter pt-5 space-y-5">
                  <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-brand-900">
                        Recent Topic Mastery
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-status-verified">
                        Steady Improvement
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      {SAMPLE_TOPICS.map((topic) => (
                        <div key={topic.label} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-text-primary">{topic.label}</span>
                            <span className="font-semibold text-brand-900">{topic.percent}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-700',
                                topic.barClass,
                              )}
                              style={{ width: `${topic.percent}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-brand-700/15 bg-brand-50/70 p-4 flex items-start gap-3">
                    <MessageSquareHeart
                      className="h-5 w-5 text-brand-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-brand-900">
                        Tutor Note • Lesson 4 Completed
                      </p>
                      <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                        &ldquo;Kidus worked confidently through velocity-time graphs today. Next
                        session we will review thermal physics past-paper questions together.&rdquo;
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div key="verified" className="animate-bp-panel-enter pt-5 space-y-4">
                  <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EEF2FF] text-[#3730A3] font-display font-bold text-sm border border-[#3730A3]/15">
                          AK
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="font-display text-sm font-bold text-brand-900">
                              Abebe Kebede
                            </p>
                            <ShieldCheck
                              className="h-4 w-4 text-status-verified"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-xs text-text-secondary">
                            6 Years Teaching • Bole, CMC &amp; Yeka
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-status-verified">
                        Admin Verified
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-xl bg-surface-canvas border border-border-subtle p-3 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-900">
                          <Award className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                          <span>Verified Degree</span>
                        </div>
                        <p className="text-xs text-text-secondary">
                          MSc in Physics • Addis Ababa University
                        </p>
                      </div>

                      <div className="rounded-xl bg-surface-canvas border border-border-subtle p-3 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-900">
                          <Lock className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                          <span>Safeguarded Contact</span>
                        </div>
                        <p className="text-xs text-text-secondary">
                          Direct phone &amp; address unlocked only after booking approval
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
