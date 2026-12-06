import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Briefcase, CheckCircle2, LogIn, MapPin, UserPlus } from 'lucide-react';
import { TutorDiscoveryWorkspace } from '@/components/discovery/TutorDiscoveryWorkspace';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { Alert } from '@/components/ui/Alert';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { BRAND_CONFIG } from '@/config/brand';
import { useAuth } from '@/context/AuthContext';
import type { TutorDiscoveryItem } from '@/services/interfaces/tutorService';
import { ROLE_HOME_PATH, ROLE_METADATA, type AuthRedirectState } from '@/types/rbac';

export function PublicTutorDiscoveryPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedTutorItem, setSelectedTutorItem] = useState<TutorDiscoveryItem | null>(null);

  function handleSelectTutor(item: TutorDiscoveryItem) {
    if (user?.role === 'PARENT') {
      navigate(`/parent/tutors/${item.tutor.id}`);
      return;
    }
    setSelectedTutorItem(item);
  }

  function buildAuthRedirectState(item: TutorDiscoveryItem): AuthRedirectState {
    return {
      from: { pathname: `/parent/tutors/${item.tutor.id}` },
      selectedTutorName: item.tutor.fullName,
    };
  }

  function handleSignInRedirect() {
    if (!selectedTutorItem) return;
    const redirectState = buildAuthRedirectState(selectedTutorItem);
    setSelectedTutorItem(null);
    navigate('/login', { state: redirectState });
  }

  function handleRegisterRedirect() {
    if (!selectedTutorItem) return;
    const redirectState = buildAuthRedirectState(selectedTutorItem);
    setSelectedTutorItem(null);
    navigate('/register?role=PARENT', { state: redirectState });
  }

  const isNonParentSignedIn = Boolean(user && user.role !== 'PARENT');

  return (
    <div className="min-h-screen flex flex-col bg-surface-canvas text-text-primary">
      <PublicNavbar />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border-subtle pb-5">
          <div className="space-y-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-brand-700 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-brand-900">
              Find a Verified Tutor
            </h1>
            <p className="text-sm sm:text-base text-text-secondary max-w-2xl">
              Browse degree-verified home and online tutors in {BRAND_CONFIG.defaultCity}. Select
              any tutor when you&apos;re ready to sign in and book lessons.
            </p>
          </div>

          {!user && (
            <div className="flex items-center gap-2 shrink-0">
              <Link to="/login">
                <Button variant="outline" size="sm" leftIcon={<LogIn className="h-4 w-4" />}>
                  Sign In
                </Button>
              </Link>
              <Link to="/register?role=PARENT">
                <Button size="sm">Create Parent Account</Button>
              </Link>
            </div>
          )}
        </div>

        <TutorDiscoveryWorkspace
          mode="public"
          onSelectTutor={handleSelectTutor}
          actionLabel={user?.role === 'PARENT' ? 'View Full Profile' : 'Select Tutor'}
        />
      </main>

      <footer className="border-t border-border-subtle bg-surface-card py-6 mt-8">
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

      {/* Login Required Prompt Modal when guest or non-parent selects a tutor */}
      <Modal
        isOpen={Boolean(selectedTutorItem)}
        onClose={() => setSelectedTutorItem(null)}
        size="md"
        title={
          isNonParentSignedIn
            ? 'Parent Account Required'
            : `Sign in to select ${selectedTutorItem?.tutor.fullName ?? 'this tutor'}`
        }
        description={
          isNonParentSignedIn && user
            ? `You are currently signed in as ${user.fullName} (${ROLE_METADATA[user.role].label}).`
            : 'Please log in to view full tutor credentials, weekly availability, and request a tutoring session.'
        }
        footer={
          isNonParentSignedIn && user ? (
            <>
              <Button variant="ghost" onClick={() => setSelectedTutorItem(null)}>
                Keep Browsing
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedTutorItem(null);
                  navigate(ROLE_HOME_PATH[user.role]);
                }}
              >
                Go to Dashboard
              </Button>
              <Button leftIcon={<LogIn className="h-4 w-4" />} onClick={handleSignInRedirect}>
                Sign In as Parent
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setSelectedTutorItem(null)}>
                Keep Browsing
              </Button>
              <Button
                variant="outline"
                leftIcon={<UserPlus className="h-4 w-4" />}
                onClick={handleRegisterRedirect}
              >
                Create Account
              </Button>
              <Button leftIcon={<LogIn className="h-4 w-4" />} onClick={handleSignInRedirect}>
                Sign In
              </Button>
            </>
          )
        }
      >
        {selectedTutorItem && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 flex items-start gap-3">
              <Avatar
                name={selectedTutorItem.tutor.fullName}
                src={selectedTutorItem.tutor.photoUrl}
                role="TUTOR"
                size="lg"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-display font-bold text-base text-text-primary">
                    {selectedTutorItem.tutor.fullName}
                  </p>
                  <Badge variant="verified" icon={<CheckCircle2 className="h-3 w-3" />}>
                    Verified
                  </Badge>
                </div>

                <div className="flex items-center gap-3 flex-wrap text-xs text-text-secondary">
                  <span className="inline-flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                    {selectedTutorItem.tutor.yearsExperience} yrs experience
                  </span>
                  <span>•</span>
                  <span className="font-semibold text-brand-900">
                    {selectedTutorItem.tutor.hourlyRateEtb} {BRAND_CONFIG.currencyCode}/hr
                  </span>
                </div>

                {selectedTutorItem.tutor.serviceAreas.length > 0 && (
                  <div className="flex items-center gap-1 text-xs text-text-secondary">
                    <MapPin className="h-3.5 w-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {selectedTutorItem.tutor.serviceAreas.join(', ')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {isNonParentSignedIn ? (
              <Alert variant="warning">
                Viewing full tutor profiles and requesting lessons requires a Parent account. Sign
                in with a Parent account to continue with{' '}
                <strong>{selectedTutorItem.tutor.fullName}</strong>.
              </Alert>
            ) : (
              <Alert variant="info">
                Sign in with your Parent account (or register a new Parent account) to continue to{' '}
                <strong>{selectedTutorItem.tutor.fullName}</strong>&apos;s full profile and schedule
                lessons.
              </Alert>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
