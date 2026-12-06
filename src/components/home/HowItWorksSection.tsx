import { Award, GraduationCap, Lock, ShieldCheck } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal';

const PARENT_STEPS = [
  {
    step: '01',
    title: "Share Your Child's Goals",
    description:
      "Add your child's curriculum, grade level, and focus subjects in under two minutes.",
  },
  {
    step: '02',
    title: 'Pick a Verified Tutor',
    description:
      'Compare admin-checked degrees, Addis Ababa neighborhoods, and transparent hourly rates in ETB.',
  },
  {
    step: '03',
    title: 'Watch Confidence Grow',
    description:
      'Follow weekly lesson attendance, topic mastery notes, and learning materials in one place.',
  },
];

const TRUST_PROMISES = [
  {
    icon: ShieldCheck,
    title: 'Manual Degree Checks',
    description: 'Every qualification certificate and ID is reviewed before a tutor is listed.',
  },
  {
    icon: Lock,
    title: 'Private Contact Protected',
    description: 'Phone numbers and home addresses stay hidden until you approve a booking.',
  },
  {
    icon: Award,
    title: 'Verified Parent Reviews',
    description: 'Only families with completed tutoring lessons can publish tutor feedback.',
  },
  {
    icon: GraduationCap,
    title: 'Clear Academic Focus',
    description: 'Progress reports track school mastery and study habits—never clinical claims.',
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="py-16 sm:py-20 bg-surface-card border-b border-border-subtle">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">
              How It Works
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-brand-900">
              From First Search to Steady Progress
            </h2>
            <p className="text-sm sm:text-base text-text-secondary">
              Three calm steps designed around busy parents and focused learners.
            </p>
          </div>
        </ScrollReveal>

        {/* Classic 3-Step Flow */}
        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-8">
          <div
            aria-hidden="true"
            className="hidden md:block absolute top-6 left-[16%] right-[16%] h-px bg-border-subtle"
          />

          {PARENT_STEPS.map((item, idx) => (
            <ScrollReveal key={item.step} delayMs={idx * 90}>
              <div className="relative flex flex-col items-center text-center px-3">
                <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-900 text-white font-display text-sm font-bold shadow-sm mb-5">
                  {item.step}
                </div>
                <h3 className="font-display text-lg font-bold text-brand-900">{item.title}</h3>
                <p className="text-sm text-text-secondary mt-2 leading-relaxed max-w-xs">
                  {item.description}
                </p>
              </div>
            </ScrollReveal>
          ))}
        </div>

        {/* Restrained 4-Item Trust Promise Bar */}
        <ScrollReveal delayMs={100}>
          <div
            id="safety"
            className="mt-14 pt-12 border-t border-border-subtle grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
          >
            {TRUST_PROMISES.map((promise) => {
              const Icon = promise.icon;
              return (
                <div key={promise.title} className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 border border-brand-700/10 text-brand-700">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-brand-900">
                      {promise.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-text-secondary mt-1 leading-relaxed">
                      {promise.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
