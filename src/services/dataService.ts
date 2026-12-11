import { Event, events as initialEvents } from "@/data/events";
import { Location, locations as initialLocations } from "@/data/locations";
import { Artist, artists as initialArtists } from "@/data/artists";
import { createLogger } from "@/utils/logger";
import { validateEvent, validateLocation, formatValidationErrors } from "@/services/validationService";
import {
  loadProgram,
  getCachedProgram,
  RemoteProgram,
  type ProgramPublicationState,
} from "@/services/remoteContentService";
import { REMOTE_REFRESH_INTERVAL_MS } from "@/config/remoteContent";
import { filterHiddenEvents, hideEvent } from "@/config/hiddenEvents";

// Créer un logger pour le service de données
const logger = createLogger('DataService');

// Types pour les données gérées par le service
export interface DataState {
  events: Event[];
  locations: Location[];
  artists: Artist[];
  publication?: ProgramPublicationState;
  isLoading: boolean;
  error: string | null;
  // True dès qu'on a chargé un programme depuis Google Sheets (cache ou fetch).
  remoteApplied: boolean;
}

// État initial des données
const initialState: DataState = {
  events: initialEvents,
  locations: initialLocations,
  artists: initialArtists,
  isLoading: false,
  error: null,
  remoteApplied: false,
};

// Singleton pour le service de données
class DataService {
  private static instance: DataService;
  private state: DataState;
  private listeners: ((state: DataState) => void)[] = [];

  private constructor() {
    logger.info('Initialisation du service de données');
    const loaded = this.loadFromLocalStorage() || initialState;
    this.state = { ...loaded, events: filterHiddenEvents(loaded.events) };

    // Hydratation immédiate depuis le cache du programme distant (synchrone),
    // puis fetch asynchrone pour appliquer la dernière version au runtime.
    const cached = getCachedProgram();
    if (cached) {
      this.applyRemoteProgram(cached, { silent: true });
    }
    void this.refreshProgram();

    // Polling : refresh automatique toutes les heures tant que l'app reste
    // ouverte. Pas de fenêtre ni de visibilité-API : on accepte qu'un onglet
    // en arrière-plan continue à interroger Sheets, c'est très peu coûteux.
    if (typeof window !== 'undefined') {
      setInterval(() => {
        void this.refreshProgram();
      }, REMOTE_REFRESH_INTERVAL_MS);
    }
  }

  // Applique un programme distant (depuis Sheets) en remplaçant events + artists.
  // Les locations restent inchangées (gérées en TS).
  private applyRemoteProgram(program: RemoteProgram, opts: { silent?: boolean } = {}): void {
    // Les événements retirés de la programmation ne doivent pas réapparaître au
    // prochain refresh du Sheet : on refiltre à chaque application.
    const events = filterHiddenEvents(program.events);
    const keptArtistIds = new Set(events.map(event => event.artistId));
    const newState: DataState = {
      ...this.state,
      events,
      artists: program.artists.filter(artist => keptArtistIds.has(artist.id)),
      publication: program.publication,
      remoteApplied: true,
      error: null,
    };
    if (opts.silent) {
      this.state = newState;
    } else {
      this.setState(newState);
    }
  }

  // Déclenche un fetch du programme distant et applique le résultat si OK.
  // Appelé au boot et par le pull-to-refresh.
  public async refreshProgram(opts: { force?: boolean } = {}): Promise<boolean> {
    try {
      const program = await loadProgram({
        forceRefresh: opts.force,
        onUpdate: (fresh) => this.applyRemoteProgram(fresh),
      });
      if (program) {
        this.applyRemoteProgram(program);
        return true;
      }
      return false;
    } catch (e) {
      logger.warn('Refresh du programme distant échoué', e);
      return false;
    }
  }

  public static getInstance(): DataService {
    if (!DataService.instance) {
      DataService.instance = new DataService();
    }
    return DataService.instance;
  }

  // Méthodes pour récupérer les données
  public getState(): DataState {
    return { ...this.state };
  }

  public getEvents(): Event[] {
    return [...this.state.events];
  }

  public getLocations(): Location[] {
    return [...this.state.locations];
  }

  public getArtists(): Artist[] {
    return [...this.state.artists];
  }

  public getArtistById(id: string): Artist | undefined {
    return this.state.artists.find(artist => artist.id === id);
  }

  public getEventById(id: string): Event | undefined {
    return this.state.events.find(event => event.id === id);
  }

  public getLocationById(id: string): Location | undefined {
    return this.state.locations.find(location => location.id === id);
  }

  public getEventsByLocationId(locationId: string): Event[] {
    return this.state.events.filter(event => event.locationId === locationId);
  }

  // Méthodes pour mettre à jour les données
  public updateEvent(updatedEvent: Event): { success: boolean; error?: string } {
    logger.info(`Mise à jour de l'événement ${updatedEvent.id}`);
    
    // Valider l'événement avant la mise à jour
    const validationResult = validateEvent(updatedEvent);
    
    if (!validationResult.isValid) {
      const errorMessage = formatValidationErrors(validationResult.errors);
      logger.error(`Validation échouée pour l'événement ${updatedEvent.id}`, errorMessage);
      
      this.setState({
        ...this.state,
        error: `Erreur de validation: ${errorMessage}`
      });
      
      return { success: false, error: errorMessage };
    }
    
    this.setState({
      ...this.state,
      events: this.state.events.map(event => 
        event.id === updatedEvent.id ? updatedEvent : event
      ),
      error: null
    });
    
    return { success: true };
  }

  public updateLocation(updatedLocation: Location): { success: boolean; error?: string } {
    logger.info(`Mise à jour du lieu ${updatedLocation.id}`);
    
    // Valider le lieu avant la mise à jour
    const validationResult = validateLocation(updatedLocation);
    
    if (!validationResult.isValid) {
      const errorMessage = formatValidationErrors(validationResult.errors);
      logger.error(`Validation échouée pour le lieu ${updatedLocation.id}`, errorMessage);
      
      this.setState({
        ...this.state,
        error: `Erreur de validation: ${errorMessage}`
      });
      
      return { success: false, error: errorMessage };
    }
    
    this.setState({
      ...this.state,
      locations: this.state.locations.map(location => 
        location.id === updatedLocation.id ? updatedLocation : location
      ),
      error: null
    });
    
    return { success: true };
  }

  public addEvent(newEvent: Event): { success: boolean; error?: string } {
    logger.info(`Ajout d'un nouvel événement: ${newEvent.title}`);
    
    // Vérifier si l'ID existe déjà
    if (this.state.events.some(event => event.id === newEvent.id)) {
      const errorMessage = `Un événement avec l'ID ${newEvent.id} existe déjà`;
      logger.error(errorMessage);
      this.setState({
        ...this.state,
        error: errorMessage
      });
      return { success: false, error: errorMessage };
    }
    
    // Valider l'événement avant l'ajout
    const validationResult = validateEvent(newEvent);
    
    if (!validationResult.isValid) {
      const errorMessage = formatValidationErrors(validationResult.errors);
      logger.error(`Validation échouée pour le nouvel événement`, errorMessage);
      
      this.setState({
        ...this.state,
        error: `Erreur de validation: ${errorMessage}`
      });
      
      return { success: false, error: errorMessage };
    }
    
    this.setState({
      ...this.state,
      events: [...this.state.events, newEvent],
      error: null
    });
    
    return { success: true };
  }

  public addLocation(newLocation: Location): { success: boolean; error?: string } {
    logger.info(`Ajout d'un nouveau lieu: ${newLocation.name}`);
    
    // Vérifier si l'ID existe déjà
    if (this.state.locations.some(location => location.id === newLocation.id)) {
      const errorMessage = `Un lieu avec l'ID ${newLocation.id} existe déjà`;
      logger.error(errorMessage);
      this.setState({
        ...this.state,
        error: errorMessage
      });
      return { success: false, error: errorMessage };
    }
    
    // Valider le lieu avant l'ajout
    const validationResult = validateLocation(newLocation);
    
    if (!validationResult.isValid) {
      const errorMessage = formatValidationErrors(validationResult.errors);
      logger.error(`Validation échouée pour le nouveau lieu`, errorMessage);
      
      this.setState({
        ...this.state,
        error: `Erreur de validation: ${errorMessage}`
      });
      
      return { success: false, error: errorMessage };
    }
    
    this.setState({
      ...this.state,
      locations: [...this.state.locations, newLocation],
      error: null
    });
    
    return { success: true };
  }

  public removeEvent(eventId: string): void {
    logger.info(`Suppression de l'événement ${eventId}`);

    // Persiste la suppression pour qu'elle résiste au refresh du programme distant.
    hideEvent(eventId);

    const events = this.state.events.filter(event => event.id !== eventId);
    const keptArtistIds = new Set(events.map(event => event.artistId));

    this.setState({
      ...this.state,
      events,
      artists: this.state.artists.filter(artist => keptArtistIds.has(artist.id))
    });
  }

  public removeLocation(locationId: string): void {
    logger.info(`Suppression du lieu ${locationId}`);
    
    this.setState({
      ...this.state,
      locations: this.state.locations.filter(location => location.id !== locationId)
    });
  }

  // Méthodes pour la persistance des données
  public saveToLocalStorage(): void {
    logger.info('Sauvegarde des données dans le localStorage');
    
    try {
      // Vérifier la disponibilité de localStorage
      if (typeof Storage === 'undefined' || !window.localStorage) {
        logger.warn('localStorage non disponible, sauvegarde ignorée');
        return;
      }
      
      // Log détaillé des données avant sauvegarde
      logger.debug('Détails des données à sauvegarder', {
        eventsCount: this.state.events.length,
        locationsCount: this.state.locations.length,
        firstLocation: this.state.locations[0] ? {
          id: this.state.locations[0].id,
          name: this.state.locations[0].name,
          x: this.state.locations[0].x,
          y: this.state.locations[0].y
        } : 'Aucun lieu'
      });
      
      // Sauvegarde des données avec protection
      try {
        localStorage.setItem('events', JSON.stringify(this.state.events));
        localStorage.setItem('locations', JSON.stringify(this.state.locations));
      } catch (storageError) {
        // Gestion spécifique des erreurs de quota localStorage
        if (storageError instanceof DOMException && storageError.code === 22) {
          logger.error('Quota localStorage dépassé, tentative de nettoyage');
          // Essayer de nettoyer d'anciennes données
          try {
            localStorage.removeItem('draft_contribution');
            localStorage.removeItem('old_data');
            // Réessayer la sauvegarde
            localStorage.setItem('events', JSON.stringify(this.state.events));
            localStorage.setItem('locations', JSON.stringify(this.state.locations));
          } catch (retryError) {
            throw new Error('Impossible de sauvegarder: espace de stockage insuffisant');
          }
        } else {
          throw storageError;
        }
      }
      
      // Vérification de la sauvegarde
      try {
        const savedLocations = localStorage.getItem('locations');
        if (savedLocations) {
          const parsedLocations = JSON.parse(savedLocations);
          logger.debug('Vérification de la sauvegarde', {
            savedLocationsCount: parsedLocations.length,
            firstSavedLocation: parsedLocations[0] ? {
              id: parsedLocations[0].id,
              name: parsedLocations[0].name,
              x: parsedLocations[0].x,
              y: parsedLocations[0].y
            } : 'Aucun lieu'
          });
        }
      } catch (verifyError) {
        logger.warn('Erreur lors de la vérification de sauvegarde:', verifyError);
      }
      
      logger.info('Données sauvegardées avec succès dans le localStorage');
    } catch (error) {
      logger.error('Erreur lors de la sauvegarde des données', error);
      this.setState({
        ...this.state,
        error: 'Erreur lors de la sauvegarde des données'
      });
    }
  }

  private loadFromLocalStorage(): DataState | null {
    logger.info('Chargement des données depuis le localStorage');
    
    try {
      // Vérifier la disponibilité de localStorage
      if (typeof Storage === 'undefined' || !window.localStorage) {
        logger.warn('localStorage non disponible, utilisation des données par défaut');
        return null;
      }
      
      // Récupérer les données du localStorage avec protection
      let eventsData: string | null = null;
      let locationsData: string | null = null;
      
      try {
        eventsData = localStorage.getItem('events');
        locationsData = localStorage.getItem('locations');
      } catch (storageError) {
        logger.warn('Erreur accès localStorage:', storageError);
        return null;
      }
      
      // Log des données récupérées
      logger.debug('Données récupérées du localStorage', {
        eventsDataExists: !!eventsData,
        locationsDataExists: !!locationsData,
        eventsDataLength: eventsData ? eventsData.length : 0,
        locationsDataLength: locationsData ? locationsData.length : 0
      });
      
      if (!eventsData || !locationsData) {
        logger.info('Aucune donnée trouvée dans le localStorage');
        return null;
      }
      
      // Parser les données avec protection
      let parsedEvents: Event[];
      let parsedLocations: Location[];
      
      try {
        parsedEvents = JSON.parse(eventsData);
        parsedLocations = JSON.parse(locationsData);
      } catch (parseError) {
        logger.error('Erreur parsing données localStorage:', parseError);
        // Nettoyer les données corrompues
        try {
          localStorage.removeItem('events');
          localStorage.removeItem('locations');
        } catch (cleanupError) {
          logger.warn('Erreur nettoyage localStorage:', cleanupError);
        }
        return null;
      }
      
      // Log des données parsées
      logger.debug('Données parsées du localStorage', {
        eventsCount: parsedEvents.length,
        locationsCount: parsedLocations.length,
        firstLocation: parsedLocations[0] ? {
          id: parsedLocations[0].id,
          name: parsedLocations[0].name,
          x: parsedLocations[0].x,
          y: parsedLocations[0].y
        } : 'Aucun lieu'
      });
      
      logger.info('Données chargées avec succès depuis le localStorage');

      return {
        events: parsedEvents,
        locations: parsedLocations,
        artists: initialArtists,
        isLoading: false,
        error: null,
        remoteApplied: false,
      };
    } catch (error) {
      logger.error('Erreur lors du chargement des données', error);
      return {
        ...initialState,
        error: 'Erreur lors du chargement des données'
      };
    }
  }

  // Méthodes pour l'import/export des données
  public exportData(): string {
    logger.info('Export des données au format JSON');
    
    try {
      const exportData = {
        events: this.state.events,
        locations: this.state.locations,
        exportDate: new Date().toISOString()
      };
      
      return JSON.stringify(exportData, null, 2);
    } catch (error) {
      logger.error('Erreur lors de l\'export des données', error);
      this.setState({
        ...this.state,
        error: 'Erreur lors de l\'export des données'
      });
      return '';
    }
  }

  public importData(jsonData: string): boolean {
    logger.info('Import des données depuis JSON');
    
    try {
      const importedData = JSON.parse(jsonData);
      
      if (!importedData.events || !importedData.locations) {
        logger.error('Format de données invalide');
        this.setState({
          ...this.state,
          error: 'Format de données invalide'
        });
        return false;
      }
      
      this.setState({
        ...this.state,
        events: importedData.events,
        locations: importedData.locations,
        error: null
      });
      
      this.saveToLocalStorage();
      return true;
    } catch (error) {
      logger.error('Erreur lors de l\'import des données', error);
      this.setState({
        ...this.state,
        error: 'Erreur lors de l\'import des données'
      });
      return false;
    }
  }

  // Système d'abonnement pour notifier les composants des changements
  public subscribe(listener: (state: DataState) => void): () => void {
    this.listeners.push(listener);
    
    // Retourner une fonction pour se désabonner
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private setState(newState: DataState): void {
    this.state = newState;
    
    // Notifier tous les abonnés
    this.listeners.forEach(listener => listener(this.state));
    
    // Sauvegarder automatiquement les changements
    this.saveToLocalStorage();
  }
}

// Exporter l'instance unique du service
export const dataService = DataService.getInstance();

// Fonction utilitaire pour récupérer un événement par ID
export const getEventById = (id: string): Event | undefined => {
  return dataService.getEventById(id);
};

// Fonction utilitaire pour récupérer un lieu par ID
export const getLocationById = (id: string): Location | undefined => {
  return dataService.getLocationById(id);
};

// Fonction utilitaire pour récupérer l'ID du lieu d'un événement
export const getLocationIdForEvent = (event: Event): string => {
  return event.locationId;
};

