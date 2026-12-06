import { Link } from 'react-router-dom';
import { GraduationCap, Mail, ShieldCheck } from 'lucide-react';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';

export function PublicFooter() {
  const { user } = useAuth();
  const findTutorsPath = user?.role === 'PARENT' ? '/parent/discover' : '/tutors';

  return (
    <footer className="border-t border-border-subtle bg-surface-card text-text-secondary">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-28 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand & Mission */}
          <div className="md:col-span-5 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white shadow-xs">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <span className="block font-display text-lg font-bold tracking-tight text-brand-900">
                  {BRAND_CONFIG.fullName}
                </span>
                <span className="block text-[11px] font-medium text-text-secondary">
                  {BRAND_CONFIG.defaultCity}, {BRAND_CONFIG.market}
                </span>
              </div>
            </Link>

            <p className="text-sm leading-relaxed max-w-sm">
              Verified home and online K–12 tutoring designed to help students build lasting
              academic confidence while giving parents clear weekly visibility.
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
              <span className="inline-flex items-center gap-1.5 font-medium text-status-verified">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Child Safeguarding First
              </span>
              <a
                href={`mailto:${BRAND_CONFIG.supportEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-brand-700 transition-colors"
              >
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {BRAND_CONFIG.supportEmail}
              </a>
            </div>
          </div>

          {/* For Parents */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-brand-900">
              For Parents
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to={findTutorsPath} className="hover:text-brand-700 transition-colors">
                  Find a Verified Tutor
                </Link>
              </li>
              <li>
                <Link to="/register?role=PARENT" className="hover:text-brand-700 transition-colors">
                  Create Parent Account
                </Link>
              </li>
              <li>
                <a href="/#how-it-works" className="hover:text-brand-700 transition-colors">
                  How It Works
                </a>
              </li>
              <li>
                <a href="/#curricula" className="hover:text-brand-700 transition-colors">
                  Supported Curricula
                </a>
              </li>
              <li>
                <a href="/#stories" className="hover:text-brand-700 transition-colors">
                  Parent Stories
                </a>
              </li>
            </ul>
          </div>

          {/* Tracks, Areas & Tutors */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-brand-900">
              Tracks &amp; Educators
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  to="/tutors?curriculumId=curr_cambridge"
                  className="hover:text-brand-700 transition-colors"
                >
                  Cambridge International Tutors
                </Link>
              </li>
              <li>
                <Link
                  to="/tutors?curriculumId=curr_eth_nat"
                  className="hover:text-brand-700 transition-colors"
                >
                  Ethiopian National Tutors
                </Link>
              </li>
              <li>
                <Link
                  to="/tutors?deliveryMode=ONLINE"
                  className="hover:text-brand-700 transition-colors"
                >
                  Online K–12 Lessons
                </Link>
              </li>
              <li>
                <Link to="/register?role=TUTOR" className="hover:text-brand-700 transition-colors">
                  Apply as a Verified Tutor
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-brand-700 transition-colors">
                  Member Sign In
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <p>
            © {new Date().getFullYear()} {BRAND_CONFIG.fullName} • {BRAND_CONFIG.defaultCity},{' '}
            {BRAND_CONFIG.market}
          </p>
          <p className="text-text-secondary">
            Transparent {BRAND_CONFIG.currencyCode} rates • Admin-checked tutor credentials
          </p>
        </div>
      </div>
    </footer>
  );
}
