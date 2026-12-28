import React, { useEffect, useState, useRef, lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
const Celebration = lazy(() => import("./components/Celebration").then((m) => ({ default: m.Celebration })));
import { AchievementType, getAchievementCelebrationMessage } from "./services/achievements";
import { AudioPlayer } from "./components/AudioPlayer";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { HashRouter } from "react-router-dom/dist/index";

// Contextes
import { NavigationProvider } from "./contexts/NavigationContext";
import { LoadingProvider } from "./contexts/LoadingContext";
import { ErrorBoundary } from "react-error-boundary";

// Composants
import { AnimatedPageTransition, isSwipeableRoute } from "./components/AnimatedPageTransition";
import OfflineIndicator from "./components/OfflineIndicator";
import { UpdateAvailableBanner } from "./components/UpdateAvailableBanner";

// Utilitaires
import { registerServiceWorker } from "./utils/serviceWorkerRegistration";

const loadAnalytics = () => import("./services/firebaseAnalytics");

// Pages — chargées à la demande (code-splitting par route).
const Map = lazy(() => import("./pages/Map"));
const Program = lazy(() => import("./pages/Program"));
const Donate = lazy(() => import("./pages/Donate"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Admin = lazy(() => import("./pages/Admin"));
const SavedEvents = lazy(() => import("./pages/SavedEvents"));
const LocationHistory = lazy(() => import("@/pages/LocationHistory").then(m => ({ default: m.LocationHistory })));
const Gallery = lazy(() => import("./pages/Gallery"));
const AnalyticsDebugger = lazy(() => import("./debug/AnalyticsDebugger"));
const About = lazy(() => import("./pages/About"));
const CoordinatesPicker = lazy(() => import("./pages/CoordinatesPicker"));
const BoArtistAuth = lazy(() => import("./features/backoffice/pages/BoArtistAuth"));
const BoOrgaShell = lazy(() => import("./features/backoffice/pages/BoOrgaShell"));
const BoReferentShell = lazy(() =>
  import("./features/backoffice/pages/BoReferentShell").then((m) => ({ default: m.BoReferentShell }))
);
const ArtistEdit = lazy(() => import("./pages/ArtistEdit"));
const QRCodePage = lazy(() => import("./pages/QRCodePage"));
const GuidedTours = lazy(() => import("./pages/GuidedTours"));
const GuidePortal = lazy(() => import("./pages/GuidePortal"));
const VisitConfirm = lazy(() => import("./pages/VisitConfirm"));
const VisitGdpr = lazy(() => import("./pages/VisitGdpr"));
const Rallye = lazy(() => import("./pages/Rallye"));

const queryClient = new QueryClient();

// Type définition pour la configuration des routes
interface RouteConfig {
  path: string;
  component: React.ComponentType;
  swipeable?: boolean;
}

/**
 * Composant qui gère les transitions entre les routes
 */
const AnimatedRoutes: React.FC = () => {
  const location = useLocation();
  const prevPathRef = useRef<string>(location.pathname);
  

  // Track route changes for analytics
  useEffect(() => {
    const previousPath = prevPathRef.current;
    const currentPath = location.pathname;
    if (previousPath !== currentPath) {
      loadAnalytics().then(({ analytics }) => {
        analytics.trackRouteChange(previousPath, currentPath);
      });
      prevPathRef.current = currentPath;
    }
  }, [location.pathname]);
  
  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);
  
  
  // Configuration des routes principales
  const mainRoutes: RouteConfig[] = [
    { path: '/map', component: Map, swipeable: false },
    // Route de débogage pour Firebase Analytics (uniquement en dev)
    { path: '/debug-analytics', component: AnalyticsDebugger },
    { path: '/program', component: Program, swipeable: false },
    { path: '/saved', component: SavedEvents, swipeable: false },
    { path: '/community', component: Gallery, swipeable: false },
    { path: '/about', component: About, swipeable: false },
    { path: '/donate', component: Donate, swipeable: false },
    { path: '/reservations', component: GuidedTours, swipeable: false },
    { path: '/reservations/confirm', component: VisitConfirm, swipeable: false },
    { path: '/reservations/accept-waitlist', component: VisitConfirm, swipeable: false },
    { path: '/reservations/cancel-waitlist', component: VisitConfirm, swipeable: false },
    { path: '/reservations/gdpr-confirm', component: VisitConfirm, swipeable: false },
    { path: '/reservations/cancel', component: VisitConfirm, swipeable: false },
    { path: '/reservations/gdpr', component: VisitGdpr, swipeable: false },
    { path: '/guide', component: GuidePortal, swipeable: false },
  ];
  
  // Configuration des routes secondaires
  const secondaryRoutes: RouteConfig[] = [
    { path: '/admin', component: Admin },
    { path: '/coordinates', component: CoordinatesPicker },
    { path: '/location-history', component: LocationHistory },
    { path: '/artiste', component: BoArtistAuth },
    { path: '/orga', component: BoOrgaShell },
    { path: '/referent', component: BoReferentShell },
    { path: '/artiste/edit', component: ArtistEdit },
    { path: '/qr', component: QRCodePage },
    { path: '/rallye', component: Rallye },
  ];
  
  // Vérifier si la page actuelle supporte la navigation par gestes
  const isSwipeablePage = isSwipeableRoute(location.pathname);
  
  // Fonction pour rendre une route avec le bon wrapper
  const renderRouteElement = (Component: React.ComponentType, enableSwipe: boolean = false): React.ReactElement => (
    <AnimatedPageTransition enableSwipe={enableSwipe}>
      <Component />
    </AnimatedPageTransition>
  );
  
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-gray-300 border-t-[#ff7a45] rounded-full animate-spin" />
      </div>
    }>
      <Routes location={location} key={location.pathname}>
        {/* La racine envoie toujours vers la carte (l'URL tapée est respectée) */}
        <Route path="/" element={<Navigate to="/map" replace />} />
        
        {/* Rediriger l'ancienne page galleries vers la galerie unifiée */}
        <Route path="/galleries" element={<Navigate to="/community" replace />} />

        {/* Routes principales avec navigation par gestes */}
        {mainRoutes.map(route => (
          <Route 
            key={route.path}
            path={route.path} 
            element={renderRouteElement(route.component, isSwipeablePage && route.swipeable)}
          />
        ))}
        
        {/* Routes secondaires sans navigation par gestes */}
        {secondaryRoutes.map(route => (
          <Route 
            key={route.path}
            path={route.path} 
            element={renderRouteElement(route.component)}
          />
        ))}
        
        {/* Route 404 */}
        <Route path="*" element={renderRouteElement(NotFound)} />
      </Routes>
    </Suspense>
  );
};

const AppContent: React.FC = () => {
  return <AnimatedRoutes />;
};

// Créer un événement personnalisé pour les achievements
export const achievementEvent = new EventTarget();

// Type pour l'événement d'achievement
export interface AchievementEventDetail {
  type: AchievementType;
  message: string;
}

// Fonction pour déclencher un événement d'achievement
export const triggerAchievementEvent = (type: AchievementType) => {
  const message = getAchievementCelebrationMessage(type);
  if (message) {
    const event = new CustomEvent<AchievementEventDetail>('achievement', {
      detail: { type, message }
    });
    achievementEvent.dispatchEvent(event);
  }
};

const App: React.FC = () => {
  // État pour les célébrations
  const [celebration, setCelebration] = useState<{
    show: boolean;
    message: string;
  }>({ show: false, message: '' });

  // Écouter les événements d'achievement
  useEffect(() => {
    console.log('[App] Initialisation des écouteurs d\'événements d\'achievement');
    
    // Gestionnaire pour l'événement interne
    const handleInternalAchievement = (event: Event) => {
      const customEvent = event as CustomEvent<AchievementEventDetail>;
      console.log('[App] Événement interne achievement reçu:', customEvent.detail);
      
      setCelebration({
        show: true,
        message: customEvent.detail.message
      });
      console.log('[App] Célébration activée avec le message:', customEvent.detail.message);
    };

    // Gestionnaire pour l'événement global
    const handleGlobalAchievement = (event: Event) => {
      const customEvent = event as CustomEvent<AchievementEventDetail>;
      console.log('[App] Événement global app-achievement reçu:', customEvent.detail);
      
      setCelebration({
        show: true,
        message: customEvent.detail.message
      });
      console.log('[App] Célébration activée avec le message:', customEvent.detail.message);
    };

    // Ajouter les écouteurs
    console.log('[App] Ajout de l\'écouteur pour l\'événement interne "achievement"');
    achievementEvent.addEventListener('achievement', handleInternalAchievement);
    
    console.log('[App] Ajout de l\'écouteur pour l\'événement global "app-achievement"');
    window.addEventListener('app-achievement', handleGlobalAchievement);


    // Nettoyer les écouteurs d'événements lors du démontage
    return () => {
      console.log('[App] Nettoyage des écouteurs d\'événements');
      try {
        achievementEvent.removeEventListener('achievement', handleInternalAchievement);
        window.removeEventListener('app-achievement', handleGlobalAchievement);
      } catch (error) {
        console.warn('[App] Error cleaning up event listeners:', error);
      }
    };
  }, []);

  // Register service worker and initialize error reporting
  useEffect(() => {
    // Afficher la base URL détectée
    console.log('[App] Base URL détectée:', (window as unknown as { APP_CONFIG?: { BASE_URL?: string } }).APP_CONFIG?.BASE_URL || '/');
    
    // Initialiser le service worker
    registerServiceWorker();

    let errorCheckInterval: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;

    const initDeferredServices = async () => {
      if (cancelled) return;
      const [
        { initEmailJS, checkAndSendErrors, setupGlobalErrorHandler },
        { initFirebaseAnalytics },
        { analytics },
        { initFavoritesSync },
        { preloadAllOfflineData },
      ] = await Promise.all([
        import("./services/errorTracking"),
        import("./services/firebaseConfig"),
        loadAnalytics(),
        import("./services/favoritesSync"),
        import("./services/offlineService"),
      ]);
      if (cancelled) return;

      setupGlobalErrorHandler();
      initEmailJS();
      initFirebaseAnalytics();
      initFavoritesSync();

      analytics.startSession();
      analytics.trackFeatureUse('app_start', {
        timestamp: new Date().toISOString(),
        referrer: document.referrer || 'direct'
      });

      errorCheckInterval = setInterval(() => {
        checkAndSendErrors();
      }, 30 * 60 * 1000);
      checkAndSendErrors();
      preloadAllOfflineData();
    };

    let rafId1 = 0;
    let rafId2 = 0;
    let idleId: number | undefined;

    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(() => {
        void initDeferredServices();
      });
    } else {
      rafId1 = window.requestAnimationFrame(() => {
        rafId2 = window.requestAnimationFrame(() => {
          void initDeferredServices();
        });
      });
    }

    return () => {
      cancelled = true;
      if (idleId !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (rafId1) window.cancelAnimationFrame(rafId1);
      if (rafId2) window.cancelAnimationFrame(rafId2);
      if (errorCheckInterval) clearInterval(errorCheckInterval);
      loadAnalytics().then(({ analytics }) => analytics.endSession());
    };
  }, []);

  // First-load performance metrics
  useEffect(() => {
    try {
      // Load time (Navigation Timing)
      const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      if (navEntries && navEntries.length > 0) {
        const nav = navEntries[0];
        const loadTime = nav.loadEventEnd - nav.startTime;
        if (isFinite(loadTime) && loadTime >= 0) {
          loadAnalytics().then(({ analytics, EventAction }) =>
            analytics.trackPerformance(EventAction.LOAD_TIME, Math.round(loadTime))
          );
        }
      } else if ((performance as Performance & { timing?: PerformanceTiming }).timing) {
        const t = (performance as Performance & { timing?: PerformanceTiming }).timing as PerformanceTiming;
        const loadTime = t.loadEventEnd - t.navigationStart;
        if (isFinite(loadTime) && loadTime >= 0) {
          loadAnalytics().then(({ analytics, EventAction }) =>
            analytics.trackPerformance(EventAction.LOAD_TIME, Math.round(loadTime))
          );
        }
      }

      // FP & FCP
      if ('PerformanceObserver' in window) {
        const paintObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const name = entry.name;
            if (name === 'first-paint') {
              loadAnalytics().then(({ analytics, EventAction }) =>
                analytics.trackPerformance(EventAction.FIRST_PAINT, Math.round(entry.startTime))
              );
            } else if (name === 'first-contentful-paint') {
              loadAnalytics().then(({ analytics, EventAction }) =>
                analytics.trackPerformance(EventAction.FIRST_CONTENTFUL_PAINT, Math.round(entry.startTime))
              );
            }
          }
        });
        try {
          paintObserver.observe({ type: 'paint', buffered: true } as PerformanceObserverInit);
        } catch (_) { /* noop */ }

        // FID
        const fidObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as PerformanceEventTiming[]) {
            const fid = entry.processingStart - entry.startTime;
            if (isFinite(fid) && fid >= 0) {
              loadAnalytics().then(({ analytics, EventAction }) =>
                analytics.trackPerformance(EventAction.FIRST_INPUT_DELAY, Math.round(fid), {
                  name: entry.name,
                  duration: Math.round(entry.duration)
                })
              );
            }
          }
        });
        try {
          fidObserver.observe({ type: 'first-input', buffered: true } as PerformanceObserverInit);
        } catch (_) { /* noop */ }
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.warn('[Perf] metrics collection failed', err);
      }
    }
  }, []);

  // Aucun code de gestion de localisation n'est nécessaire ici
  // La gestion de la localisation est maintenant gérée directement dans le composant AudioActivator

  return (
    <QueryClientProvider client={queryClient}>
      <LoadingProvider>
        <TooltipProvider>
          <Toaster />
          <UpdateAvailableBanner />
            <HashRouter>
              <NavigationProvider>
                <AppContent />
                <OfflineIndicator />
                {celebration.show && (
                  <Suspense fallback={null}>
                    <Celebration 
                      trigger={celebration.show} 
                      message={celebration.message} 
                      duration={5000}
                      onComplete={() => setCelebration({ show: false, message: '' })}
                    />
                  </Suspense>
                )}
              </NavigationProvider>
            </HashRouter>
        </TooltipProvider>
      </LoadingProvider>
    </QueryClientProvider>
  );
};

export default App;

