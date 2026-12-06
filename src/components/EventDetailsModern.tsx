import { useState, useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { TreasureButton } from "@/components/ui/TreasureButton";
import { ActionButton } from "@/components/ui/ActionButton";
import { useSwipeNavigation } from "@/hooks/useSwipeNavigation";
import { useKeyboardNavigation } from "@/hooks/useKeyboardNavigation";
import { SwipeIndicator } from "@/components/ui/SwipeIndicator";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { getImagePath } from "@/utils/imagePaths";
import { cloudinaryThumb, cloudinaryOriginal } from "@/utils/cloudinary";
import { safeHttpUrl } from "@/utils/url";
import { setEventContributionContext } from "@/services/contextualContributionService";
import ReactMarkdown from "react-markdown";
import { Event } from "@/data/events";
import Share2 from "lucide-react/dist/esm/icons/share-2";
import MapPin from "lucide-react/dist/esm/icons/map-pin";
import Calendar from "lucide-react/dist/esm/icons/calendar";
import Mail from "lucide-react/dist/esm/icons/mail";
import Globe from "lucide-react/dist/esm/icons/globe";
import Phone from "lucide-react/dist/esm/icons/phone";
import Facebook from "lucide-react/dist/esm/icons/facebook";
import Youtube from "lucide-react/dist/esm/icons/youtube";
import Music2 from "lucide-react/dist/esm/icons/music-2";
import Users from "lucide-react/dist/esm/icons/users";
import User from "lucide-react/dist/esm/icons/user";
import Bookmark from "lucide-react/dist/esm/icons/bookmark";
import BookmarkCheck from "lucide-react/dist/esm/icons/bookmark-check";
import X from "lucide-react/dist/esm/icons/x";
import ChevronDown from "lucide-react/dist/esm/icons/chevron-down";
import ChevronUp from "lucide-react/dist/esm/icons/chevron-up";
import MessageSquareQuote from "lucide-react/dist/esm/icons/message-square-quote";
import ArrowLeft from "lucide-react/dist/esm/icons/arrow-left";
import ArrowRight from "lucide-react/dist/esm/icons/arrow-right";
import Download from "lucide-react/dist/esm/icons/download";
import { analytics, EventAction, trackInteraction } from "@/services/firebaseAnalytics";
import { addToCalendar, isCalendarSupported, CalendarErrorType } from "@/services/calendarService";
import { toast } from "@/components/ui/use-toast";
import { createLogger } from "@/utils/logger";
import { getBackgroundFallback } from "@/utils/backgroundUtils";
import { getSavedEvents, saveEvent, removeSavedEvent } from "@/services/savedEvents";
import { useEvents } from "@/hooks/useData";
import { neighboursByDay, startLabel, type DayNeighbours } from "@/utils/neighborhood";
import ChevronRight from "lucide-react/dist/esm/icons/chevron-right";
import { artists as fallbackArtists } from "@/data/artists";
import { dataService } from "@/services/dataService";
import { ShareButton } from "@/components/ShareButton";
import { getLocationNameById } from "@/data/locations";
import { buildShareUrl, buildApiShareUrl } from "@/utils/url";


// Une ligne d'événement lié (voisin ou autre exposition). Cliquable si
// `onSelect` est fourni ; sinon simple affichage. La ligne courante est mise
// en évidence et n'est jamais cliquable.
const EventRow = ({
  title,
  meta,
  time,
  onSelect,
  current = false,
}: {
  title: string;
  meta: string;
  time?: string;
  onSelect?: () => void;
  current?: boolean;
}) => {
  const body = (
    <>
      {time && (
        <span className="w-12 flex-shrink-0 text-sm font-semibold text-[#1a2138]">{time}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-sm text-[#1a2138] break-words">{title}</span>
        <span className="block text-xs text-gray-600 mt-0.5 break-words">{meta}</span>
      </span>
      {onSelect && <ChevronRight className="h-4 w-4 mt-0.5 flex-shrink-0 text-gray-500" aria-hidden="true" />}
    </>
  );
  const base = "flex w-full items-center gap-3 p-3 rounded-lg text-left";
  if (!onSelect) {
    return (
      <div className={`${base} ${current ? "bg-amber-50 border-l-4 border-amber-400" : "bg-white/70"}`}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`${base} bg-white/70 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1a2138]`}
    >
      {body}
    </button>
  );
};

// Jours de présence d'une exposition, en clair (« samedi et dimanche »).
const daysText = (days: Event["days"]): string =>
  days.length > 1 ? "samedi et dimanche" : days[0] ?? "";

interface EventDetailsProps {
  event: Event | null;
  isOpen: boolean;
  onClose: () => void;
  source: "map" | "program" | "saved";
  navigableEvents?: Event[];
  currentIndex?: number;
  onIndexChange?: (index: number) => void;
  /** Ouvre un autre événement (voisin du même lieu) dans cette même fiche. */
  onSelectEvent?: (event: Event) => void;
}

// Composant pour afficher la description de l'artiste avec un teaser et une option pour développer
interface ArtistDescriptionProps {
  text: string;
}

const ArtistDescription = ({ text }: ArtistDescriptionProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  
  const createTeaser = (fullText: string): string => {
    const maxLength = 120;
    if (fullText.length <= maxLength) return fullText;
    const truncated = fullText.substring(0, maxLength);
    const lastSpaceIndex = truncated.lastIndexOf(' ');
    return truncated.substring(0, lastSpaceIndex) + '...';
  };
  
  const teaser = createTeaser(text);
  const showExpandOption = text.length > teaser.length;
  
  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };
  
  return (
    <div className="text-sm text-gray-700">
      <div 
        onClick={showExpandOption ? toggleExpand : undefined}
        className={showExpandOption ? "cursor-pointer" : ""}
      >
        <ReactMarkdown components={{
          p: ({node, ...props}) => <p className="mb-3" {...props} />,
          h2: ({node, ...props}) => <h2 className="text-lg font-bold mb-2" {...props} />,
          h3: ({node, ...props}) => <h3 className="text-md font-semibold mb-2" {...props} />,
        }}>
          {isExpanded ? text : teaser}
        </ReactMarkdown>
        
        {showExpandOption && (
          <div className="flex items-center text-xs text-gray-500 mt-1">
            {isExpanded ? (
              <>
                <ChevronUp className="h-3 w-3 mr-1" />
                <span>Réduire</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3 mr-1" />
                <span>Voir plus</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const EventDetailsNew = ({
  event,
  isOpen,
  onClose,
  source,
  navigableEvents = [],
  currentIndex = 0,
  onIndexChange,
  onSelectEvent
}: EventDetailsProps) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  // Programme complet (même source que la carte) : l'ancien accès statique
  // renvoyait toujours une liste vide en production.
  const { events: allEvents } = useEvents();
  // Remonte la fiche en haut à chaque changement d'événement (voisin, swipe).
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [event?.id]);

  const [savedEvents, setSavedEvents] = useState<Event[]>([]);
  const [calendarSupported, setCalendarSupported] = useState<boolean>(false);
  const [isSharing, setIsSharing] = useState(false);

  // Autres événements du même lieu, et ce qui les relie à celui affiché.
  const isExpo = event?.type === "exposition";
  const sameLocationEvents = useMemo(
    () =>
      event?.locationId
        ? allEvents.filter((e) => e.locationId === event.locationId && e.id !== event.id)
        : [],
    [event, allEvents]
  );
  const expoSiblings = useMemo(
    () => (isExpo ? sameLocationEvents.filter((e) => e.type === "exposition") : []),
    [isExpo, sameLocationEvents]
  );
  const neighbourDays: DayNeighbours[] = useMemo(
    () => (event && !isExpo ? neighboursByDay(event, sameLocationEvents) : []),
    [event, isExpo, sameLocationEvents]
  );
  
  // Tracking: ouverture du panneau de détails
  useEffect(() => {
    if (isOpen && event) {
      analytics.trackProgramInteraction(EventAction.EVENT_DETAILS, {
        event_id: event.id,
        event_title: event.title,
        source
      });
    }
  }, [isOpen, event, source]);
  
  // Vérifier si l'événement est sauvegardé au chargement
  useEffect(() => {
    if (event) {
      const currentSavedEvents = getSavedEvents();
      setSavedEvents(currentSavedEvents);
      setCalendarSupported(isCalendarSupported());
    }
  }, [event]);
  
  // Vérifier si l'événement actuel est sauvegardé
  const isSaved = event ? savedEvents.some(saved => saved.id === event.id) : false;
  
  // Hook de swipe
  const swipe = useSwipeNavigation({
    items: navigableEvents,
    currentIndex,
    onIndexChange: onIndexChange || (() => {}),
  });
  
  // Hook de navigation clavier
  useKeyboardNavigation({
    onPrevious: swipe.goPrevious,
    onNext: swipe.goNext,
    onClose,
    enabled: navigableEvents.length > 1 && isOpen
  });
  
  // Fonction pour naviguer vers la carte
  const navigateToMap = () => {
    if (!event) return;
    
    trackInteraction(EventAction.CLICK, 'view_on_map_button', {
      from: 'event_details',
      event_id: event.id,
      location_id: event.locationId,
      source
    });
    
    onClose();
    
    setTimeout(() => {
      navigate(`/map`, { 
        state: { 
          highlightLocationId: event.locationId,
          fromEvent: true,
          timestamp: new Date().getTime()
        } 
      });
    }, 100);
  };
  
  // Fonction pour contribuer à la galerie communautaire
  const handleContribute = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!event) return;
    
    setEventContributionContext(event);
    navigate("/community?tab=contribute");
    onClose();
    
    analytics.trackCommunityInteraction(EventAction.CONTRIBUTION, {
      from: 'event_details',
      event_id: event.id,
      event_title: event.title
    });
  };

  // Fonction pour gérer la sauvegarde/suppression d'un événement
  const toggleSaveEvent = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!event) return;
    
    const isCurrentlySaved = savedEvents.some(saved => saved.id === event.id);
    
    if (isCurrentlySaved) {
      removeSavedEvent(event.id);
      setSavedEvents(getSavedEvents());
      analytics.trackContentInteraction(EventAction.UNSAVE, 'event', event.id, {
        event_title: event.title,
        source
      });
    } else {
      saveEvent(event);
      setSavedEvents(getSavedEvents());
      analytics.trackContentInteraction(EventAction.SAVE, 'event', event.id, {
        event_title: event.title,
        source
      });
    }
  };
  
  // Fonction pour ajouter un événement au calendrier
  const handleAddToCalendar = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!event) return;
    
    try {
      // addToCalendar ne lève pas d'exception : il faut vérifier son résultat,
      // sinon un échec affichait quand même « Événement ajouté ».
      const result = await addToCalendar(event);

      if (!result.success) {
        toast({
          title: "Erreur",
          description: result.errorType === CalendarErrorType.NOT_SUPPORTED
            ? "Votre navigateur ne supporte pas cette fonctionnalité."
            // Le message d'origine est affiché : sans lui, un échec sur mobile
            // est indiagnosticable (pas de console accessible sur téléphone).
            : `Impossible d'ajouter l'événement au calendrier.${result.errorMessage ? ` (${result.errorMessage})` : ""}`,
          variant: "destructive"
        });
        return;
      }

      toast({
        title: "Événement ajouté",
        description: "L'événement a été ajouté à votre calendrier.",
      });
      
      analytics.trackProgramInteraction(EventAction.CLICK, {
        action: 'calendar_add',
        event_id: event.id,
        event_title: event.title,
        source
      });
    } catch (error) {
      const err = error as { type?: CalendarErrorType; cancelled?: boolean };
      let errorMessage = "Impossible d'ajouter l'événement au calendrier.";

      if (err.type === CalendarErrorType.NOT_SUPPORTED) {
        errorMessage = "Votre navigateur ne supporte pas cette fonctionnalité.";
      } else if (err.cancelled) {
        return;
      }
      
      toast({
        title: "Erreur",
        description: errorMessage,
        variant: "destructive"
      });
    }
  };
  
  // Fonction pour télécharger l'image de l'événement
  const handleDownloadImage = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!event || !event.imageUrl) return;

    try {
      const imageUrl = cloudinaryOriginal(event.imageUrl) || event.imageUrl;

      // Récupérer l'image
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error('Impossible de télécharger l\'image');

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      // Créer élément de téléchargement
      const a = document.createElement('a');
      a.href = url;
      a.download = `${event.title || event.artistName || 'image'}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      analytics.trackContentInteraction(EventAction.CLICK, 'download_image', event.id, {
        event_title: event.title,
        event_type: event.type
      });
    } catch (error) {
      console.error('Erreur téléchargement image:', error);
      toast({
        title: "Erreur",
        description: "Impossible de télécharger l'image",
        variant: "destructive"
      });
    }
  };

  // Si pas d'événement ou si le dialogue n'est pas ouvert, ne rien afficher
  if (!event || !isOpen) return null;
  
  // Récupérer l'artiste correspondant à l'événement (programme distant si dispo, sinon fallback statique)
  const artist =
    dataService.getArtistById(event.artistId) ??
    fallbackArtists.find(a => a.id === event.artistId);
  
  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 z-[100] flex items-center justify-center p-4">
      <div 
        ref={scrollRef}
        className="max-w-lg w-full max-h-[75vh] overflow-y-auto rounded-2xl shadow-2xl relative bg-amber-50/95 backdrop-blur-sm"
        onClick={(e) => e.stopPropagation()}
      >
        
        <div className="relative z-10 p-6">
          {/* Boutons en haut à droite */}
          <div className="flex justify-end items-center gap-2 mb-2">
            {/* Bouton enregistrer/retirer des favoris */}
            <button
              onClick={toggleSaveEvent}
              className={`h-10 w-10 flex items-center justify-center rounded-full border-2 transition-colors ${
                isSaved
                  ? 'bg-amber-50 border-amber-500 text-amber-500'
                  : 'bg-white/70 border-gray-300 text-gray-600 hover:border-amber-500 hover:text-amber-500'
              }`}
              title={isSaved ? "Retirer des favoris" : "Ajouter aux favoris"}
            >
              {isSaved ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}
            </button>

            {/* Bouton témoignage/citation */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleContribute(e);
              }}
              className="h-10 w-10 flex items-center justify-center rounded-full border-2 bg-white/70 border-gray-300 text-gray-600 hover:border-amber-500 hover:text-amber-500 transition-colors"
              title="Partager un témoignage"
            >
              <MessageSquareQuote className="h-5 w-5" />
            </button>
            
            {/* Bouton sauvegarder/calendrier */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleAddToCalendar(e);
              }}
              className="h-10 w-10 flex items-center justify-center rounded-full border-2 bg-white/70 border-gray-300 text-gray-600 hover:border-amber-500 hover:text-amber-500 transition-colors"
              title="Ajouter au calendrier"
            >
              <Calendar className="h-5 w-5" />
            </button>

            {/* Bouton télécharger l'image */}
            {event.imageUrl && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDownloadImage(e);
                }}
                className="h-10 w-10 flex items-center justify-center rounded-full border-2 bg-white/70 border-gray-300 text-gray-600 hover:border-amber-500 hover:text-amber-500 transition-colors"
                title="Télécharger l'image"
              >
                <Download className="h-5 w-5" />
              </button>
            )}

            {/* Bouton situer sur la carte */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigateToMap();
              }}
              className="h-10 w-10 flex items-center justify-center rounded-full border-2 bg-white/70 border-gray-300 text-gray-600 hover:border-amber-500 hover:text-amber-500 transition-colors"
              title="Voir sur la carte"
            >
              <MapPin className="h-5 w-5" />
            </button>
            
            {/* Bouton share - Style uniforme */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (isSharing) return;

                // Résolution de la meilleure image disponible
                const bestImage = event.imageUrl || artist?.thumbnail || artist?.image || artist?.photos?.[0];
                const absoluteImgUrl = bestImage 
                  ? (bestImage.startsWith('http') ? bestImage : `${window.location.origin}${getImagePath(bestImage)}`)
                  : undefined;

                const shareUrl = buildApiShareUrl(
                  source === "map" ? `/map?event=${event.id}` : `/program?event=${event.id}`,
                  `${event.title} - Île Feydeau`,
                  `Découvrez ${event.title} par ${event.artistName} sur l'Île Feydeau à Nantes!`,
                  absoluteImgUrl
                );
                if (navigator.share) {
                  setIsSharing(true);
                  navigator.share({
                    title: `${event.title} - Île Feydeau`,
                    text: `Découvrez ${event.title} par ${event.artistName} sur l'Île Feydeau à Nantes!`,
                    url: shareUrl
                  }).catch((err: any) => {
                    if (err?.name !== 'AbortError') {
                      console.error('Error sharing:', err);
                    }
                  }).finally(() => setIsSharing(false));
                } else {
                  navigator.clipboard.writeText(shareUrl);
                  alert('Lien copié !');
                }
              }}
              disabled={isSharing}
              className="h-10 w-10 flex items-center justify-center rounded-full border-2 bg-white/70 border-gray-300 text-gray-600 hover:border-amber-500 hover:text-amber-500 transition-colors disabled:opacity-50"
              title="Partager"
            >
              <Share2 className="h-5 w-5" />
            </button>
            
            {/* Bouton retour - Style uniforme */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="h-10 w-10 flex items-center justify-center rounded-full border-2 bg-white/70 border-gray-300 text-gray-600 hover:border-amber-500 hover:text-amber-500 transition-colors"
              title="Retour"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          </div>
          
          {/* Indicateur de swipe */}
          {navigableEvents.length > 1 && (
            <div className="flex justify-center mb-4">
              <SwipeIndicator
                currentIndex={swipe.currentIndex}
                totalCount={swipe.totalCount}
                canGoPrevious={swipe.canGoPrevious}
                canGoNext={swipe.canGoNext}
                onPrevious={swipe.goPrevious}
                onNext={swipe.goNext}
                showArrows={true}
                showCounter={true}
              />
            </div>
          )}
          
          {/* Header avec titre - Style épuré */}
          <div className="mb-6 pb-4">
            <h2 className="text-2xl font-bold text-[#1a2138] font-serif mb-2">
              {event.artistName || event.title}
            </h2>
            <p className="text-sm text-gray-600 font-medium">
              {event.title && event.artistName && event.title !== event.artistName ? `${event.title} • ` : ''}
              {event.category || (event.type === 'exposition' ? 'Exposition' : 'Concert')}
            </p>
          </div>
          
          {/* Informations pratiques */}
          <div className="mb-6">
            <div className="space-y-3 px-4">
              <div className="flex items-center text-sm text-gray-700">
                <Calendar className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" />
                <span>{isExpo ? `Horaires d'ouverture : ${event.time}` : event.time}</span>
              </div>
              <div className="flex items-center text-sm text-gray-700">
                <MapPin className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" />
                <span>{getLocationNameById(event.locationId) || event.locationName}</span>
              </div>
            </div>
          </div>
          
          
          {/* Vignette de l'artiste */}
          {(artist?.thumbnail || artist?.image) && (
            <div className="mb-6 rounded-xl overflow-hidden shadow-sm">
              <img
                src={cloudinaryThumb(artist.thumbnail || artist.image, 800, 512) || getImagePath(artist.thumbnail || artist.image)}
                alt={`Vignette de ${artist.name}`}
                className="w-full max-h-64 object-cover"
                loading="lazy"
              />
            </div>
          )}

          {/* Description de l'artiste */}
          {artist?.presentation && (
            <div className="mb-6">
              <ArtistDescription text={artist.presentation} />
            </div>
          )}

          {/* Informations de contact (concerts ET expos si renseigné) */}
          {artist && (artist.email || artist.website || artist.phone || artist.instagram || artist.facebook || artist.youtube || artist.tiktok) && (
            <div className="mb-6 p-4 bg-gray-50 rounded-xl">
              <h3 className="font-semibold text-[#1a2138] mb-3 font-serif text-lg">
                Contact & Réseaux
              </h3>
              <div className="space-y-3">
                {/* Email */}
                {artist.email && (
                  <div className="flex items-center text-sm text-gray-700">
                    <Mail className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="Email" />
                    <a href={`mailto:${artist.email}`} className="text-blue-600 hover:underline min-h-0 break-all min-w-0">
                      {artist.email}
                    </a>
                  </div>
                )}

                {/* Site web */}
                {safeHttpUrl(artist.website) && (
                  <div className="flex items-center text-sm text-gray-700">
                    <Globe className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="Site web" />
                    <a
                      href={safeHttpUrl(artist.website)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline min-h-0 break-all min-w-0"
                    >
                      {artist.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                    </a>
                  </div>
                )}

                {/* Téléphone */}
                {artist.phone && (
                  <div className="flex items-center text-sm text-gray-700">
                    <Phone className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="Téléphone" />
                    <a
                      href={`tel:${artist.phone}`}
                      className="text-blue-600 hover:underline min-h-0"
                    >
                      {artist.phone}
                    </a>
                  </div>
                )}

                {/* Facebook */}
                {safeHttpUrl(artist.facebook) && (
                  <div className="flex items-center text-sm text-gray-700">
                    <Facebook className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="Facebook" />
                    <a
                      href={safeHttpUrl(artist.facebook)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline min-h-0"
                    >
                      Voir la page
                    </a>
                  </div>
                )}

                {/* Instagram : pas de lien ici, le widget plus bas l'affiche déjà */}

                {/* YouTube */}
                {safeHttpUrl(artist.youtube) && (
                  <div className="flex items-center text-sm text-gray-700">
                    <Youtube className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="YouTube" />
                    <a
                      href={safeHttpUrl(artist.youtube)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline min-h-0 break-all min-w-0"
                    >
                      {artist.youtube.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                    </a>
                  </div>
                )}

                {/* TikTok */}
                {safeHttpUrl(artist.tiktok) && (
                  <div className="flex items-center text-sm text-gray-700">
                    <Music2 className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="TikTok" />
                    <a
                      href={safeHttpUrl(artist.tiktok)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline min-h-0 break-all min-w-0"
                    >
                      {artist.tiktok.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                    </a>
                  </div>
                )}

                {/* Directeur/Chef */}
                {artist.director && (
                  <div className="flex items-center text-sm text-gray-700">
                    <User className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="Direction" />
                    <span className="text-gray-700">{artist.director}</span>
                  </div>
                )}

                {/* Membres */}
                {artist.members && (
                  <div className="flex items-center text-sm text-gray-700">
                    <Users className="h-4 w-4 mr-3 flex-shrink-0 text-gray-600" aria-label="Membres" />
                    <span className="text-gray-700">{artist.members}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Galerie photos de l'artiste */}
          {event.type === "concert" && artist?.photos && artist.photos.length > 0 && (
            <div className="mb-6 p-4 bg-gray-50 rounded-xl">
              <h3 className="font-semibold text-[#1a2138] mb-3 font-serif text-lg">
                Photos
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {artist.photos.map((photo, index) => (
                  <div key={index} className="relative pb-[75%] overflow-hidden rounded-xl shadow-sm">
                    <img 
                      src={getImagePath(photo)} 
                      alt={`${event.artistName} - photo ${index + 1}`}
                      className="absolute top-0 left-0 object-cover w-full h-full"
                      loading="lazy"
                      onError={(e) => {
                        console.error(`Erreur de chargement de l'image: ${photo}`);
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Galerie vidéos de l'artiste */}
          {event.type === "concert" && artist?.videos && artist.videos.length > 0 && (
            <div className="mb-6 p-4 bg-gray-50 rounded-xl">
              <h3 className="font-semibold text-[#1a2138] mb-3 font-serif text-lg">
                Vidéos
              </h3>
              <div className="grid grid-cols-1 gap-4">
                {artist.videos.map((videoUrl, index) => {
                  // Traitement des URLs YouTube
                  let embedUrl = videoUrl;
                  
                  if (videoUrl.includes('youtube.com') || videoUrl.includes('youtu.be')) {
                    let videoId = '';
                    
                    if (videoUrl.includes('youtube.com/watch?v=')) {
                      videoId = videoUrl.split('v=')[1];
                      const ampersandPosition = videoId.indexOf('&');
                      if (ampersandPosition !== -1) {
                        videoId = videoId.substring(0, ampersandPosition);
                      }
                    } else if (videoUrl.includes('youtu.be/')) {
                      videoId = videoUrl.split('youtu.be/')[1];
                    }
                    
                    if (videoId) {
                      embedUrl = `https://www.youtube.com/embed/${videoId}`;
                    }
                  }
                  
                  return (
                    <div key={index} className="relative w-full pb-[56.25%] overflow-hidden rounded-lg">
                      <iframe
                        src={embedUrl}
                        title={`${event.artistName} - vidéo ${index + 1}`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="absolute top-0 left-0 w-full h-full"
                        loading="lazy"
                      ></iframe>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Widget Instagram */}
          {artist && artist.instagram && (() => {
            const extractInstagramHandle = (url: string): string => {
              if (!url) return "";

              try {
                const u = new URL(url);
                const cleanedPath = u.pathname.replace(/\/$/, "");
                const parts = cleanedPath.split('/').filter(Boolean);
                return parts.pop() || "";
              } catch {
                const cleaned = url.split('?')[0].replace(/\/$/, "").trim();
                if (cleaned.startsWith('@')) {
                  return cleaned.substring(1);
                }
                const parts = cleaned.split('/').filter(Boolean);
                return parts.pop() || cleaned;
              }
            };

            const handle = extractInstagramHandle(artist.instagram);
            if (!handle || !/^[a-zA-Z0-9._]{1,30}$/.test(handle)) return null;
            
            return (
              <div className="mb-6">
                <div 
                  className="instagram-embed-container w-full overflow-hidden rounded-lg relative" 
                  style={{
                    paddingBottom: '100%',
                    height: 0
                  }}
                >
                  <iframe
                    title={`Instagram feed de ${event.artistName}`}
                    src={`https://www.instagram.com/${handle}/embed?hidecaption=1&header=0`}
                    width="100%"
                    height="100%"
                    frameBorder="0"
                    scrolling="no"
                    allowTransparency={true}
                    loading="lazy"
                    style={{
                      position: 'absolute',
                      top: '-43px',
                      left: 0,
                      width: '100%',
                      height: 'calc(100% + 43px)'
                    }}
                  ></iframe>
                </div>
              </div>
            );
          })()}

          {/* Exposition : les autres expositions du même bâtiment */}
          {isExpo && expoSiblings.length > 0 && (
            <section className="mb-6 p-4 bg-gray-50 rounded-xl">
              <h3 className="font-semibold text-[#1a2138] mb-3 font-serif text-lg">
                Dans ce bâtiment
              </h3>
              <ul className="space-y-2">
                {expoSiblings.map((sibling) => (
                  <li key={sibling.id}>
                    <EventRow
                      title={sibling.artistName || sibling.title}
                      meta={`${sibling.category || "Exposition"} · ${daysText(sibling.days)}`}
                      onSelect={onSelectEvent ? () => onSelectEvent(sibling) : undefined}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Concert : ce qui se joue juste avant et juste après, au même endroit */}
          {!isExpo && neighbourDays.length > 0 && (
            <section className="mb-6 p-4 bg-gray-50 rounded-xl">
              <h3 className="font-semibold text-[#1a2138] mb-3 font-serif text-lg">
                Avant et après, à {getLocationNameById(event.locationId) || event.locationName}
              </h3>
              <div className="space-y-4">
                {neighbourDays.map(({ day, before, after }) => (
                  <div key={day}>
                    <p className="text-xs font-bold text-[#1a2138] capitalize mb-1.5">{day}</p>
                    <ul className="space-y-2">
                      {before && (
                        <li>
                          <EventRow
                            time={startLabel(before.time)}
                            title={before.artistName || before.title}
                            meta="Avant"
                            onSelect={onSelectEvent ? () => onSelectEvent(before) : undefined}
                          />
                        </li>
                      )}
                      <li>
                        <EventRow
                          current
                          time={startLabel(event.time)}
                          title={event.artistName || event.title}
                          meta="Ce concert"
                        />
                      </li>
                      {after && (
                        <li>
                          <EventRow
                            time={startLabel(after.time)}
                            title={after.artistName || after.title}
                            meta="Après"
                            onSelect={onSelectEvent ? () => onSelectEvent(after) : undefined}
                          />
                        </li>
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

        </div>
      </div>
    </div>
  );
};
