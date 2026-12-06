import { useEffect, useMemo, useState } from 'react';
import {
  CurriculumExplorerSection,
  type CurriculumCatalogItem,
} from '@/components/home/CurriculumExplorerSection';
import { FeaturedTutorsSection } from '@/components/home/FeaturedTutorsSection';
import { HeroSection } from '@/components/home/HeroSection';
import { HowItWorksSection } from '@/components/home/HowItWorksSection';
import { LearningExperienceSection } from '@/components/home/LearningExperienceSection';
import { ParentPreviewSection } from '@/components/home/ParentPreviewSection';
import { StoriesAndCtaSection } from '@/components/home/StoriesAndCtaSection';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { useAuth } from '@/context/AuthContext';
import { curriculumService, tutorService } from '@/services';
import type { TutorDiscoveryItem } from '@/services/interfaces/tutorService';
import type { Curriculum, Subject } from '@/types/domain';

export function LandingPage() {
  const { user } = useAuth();
  const isParentSignedIn = user?.role === 'PARENT';

  const [catalog, setCatalog] = useState<CurriculumCatalogItem[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [activeCurriculumId, setActiveCurriculumId] = useState('');
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [featuredTutors, setFeaturedTutors] = useState<TutorDiscoveryItem[]>([]);
  const [loadingTutors, setLoadingTutors] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadCatalog() {
      try {
        const [curricula, serviceAreas] = await Promise.all([
          curriculumService.getCurricula(true),
          curriculumService.getLocations(),
        ]);

        const entries = await Promise.all(
          curricula.map(async (curriculum) => {
            const [grades, subjects] = await Promise.all([
              curriculumService.getGradesByCurriculum(curriculum.id),
              curriculumService.getSubjectsByCurriculum(curriculum.id, true),
            ]);
            return { curriculum, grades, subjects };
          }),
        );

        if (!active) return;
        setCatalog(entries);
        setLocations(serviceAreas);
        if (entries.length > 0) {
          setActiveCurriculumId(entries[0].curriculum.id);
        }
      } catch {
        // Keep page responsive even if catalog fetch fails transiently
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }

    async function loadFeaturedTutors() {
      try {
        const items = await tutorService.searchVerifiedTutors({
          sortBy: 'HIGHEST_SCORE',
        });
        if (active) {
          setFeaturedTutors(items.slice(0, 3));
        }
      } catch {
        // Fallback CTA remains visible in FeaturedTutorsSection
      } finally {
        if (active) setLoadingTutors(false);
      }
    }

    loadCatalog();
    loadFeaturedTutors();

    return () => {
      active = false;
    };
  }, []);

  const curriculumMap = useMemo(() => {
    const map = new Map<string, Curriculum>();
    for (const entry of catalog) {
      map.set(entry.curriculum.id, entry.curriculum);
    }
    return map;
  }, [catalog]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const entry of catalog) {
      for (const subject of entry.subjects) {
        map.set(subject.id, subject);
      }
    }
    return map;
  }, [catalog]);

  return (
    <div className="min-h-screen flex flex-col bg-surface-canvas text-text-primary">
      <PublicNavbar />

      <main className="flex-1">
        <HeroSection
          catalog={catalog}
          locations={locations}
          isParentSignedIn={isParentSignedIn}
        />

        <FeaturedTutorsSection
          tutors={featuredTutors}
          loading={loadingTutors}
          curriculumMap={curriculumMap}
          subjectMap={subjectMap}
          isParentSignedIn={isParentSignedIn}
        />

        <LearningExperienceSection
          locations={locations}
          isParentSignedIn={isParentSignedIn}
        />

        <ParentPreviewSection />

        <CurriculumExplorerSection
          catalog={catalog}
          activeCurriculumId={activeCurriculumId}
          onSelectCurriculum={setActiveCurriculumId}
          loading={loadingCatalog}
          isParentSignedIn={isParentSignedIn}
        />

        <HowItWorksSection />

        <StoriesAndCtaSection isParentSignedIn={isParentSignedIn} />
      </main>

      <PublicFooter />
    </div>
  );
}
