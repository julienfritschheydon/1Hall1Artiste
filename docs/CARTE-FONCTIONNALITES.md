# Carte des fonctionnalités

Chaque parcours critique de l'application, avec son URL, le profil nécessaire,
les éléments à utiliser (identifiants `data-testid`) et le résultat attendu.

Un contrôle CI (`npm run check:carte`) vérifie que chaque identifiant cité ici
existe encore dans `src/`. Renommer ou supprimer un `data-testid` sans mettre
cette carte à jour fait donc échouer la CI.

Les parcours 2 à 7 sont décrits à partir du code et ont leurs identifiants. Les
parcours qui s'exécutent seuls à l'ouverture d'un lien (confirmation, acceptation
de place) n'ont pas de bouton : leur résultat s'affiche dans `data-testid="visit-result"` ou `data-testid="visit-error"`.

## Parcours 1 : s'inscrire à une visite guidée

- **URL** : `/reservations`
- **Profil** : visiteur non connecté
- **Étapes** :
  1. Choisir une visite dans la liste : `data-testid="tour-card"` (un bouton par visite).
  2. Renseigner l'e-mail : `data-testid="reservation-email"`.
  3. Renseigner le prénom : `data-testid="reservation-first-name"`.
  4. Renseigner le nom : `data-testid="reservation-last-name"`.
  5. Valider : `data-testid="reservation-submit"`. Le formulaire complet est `data-testid="reservation-form"`.
- **Résultat attendu** : inscription enregistrée immédiatement, avec un e-mail
  récapitulatif. Si la visite est complète, le bouton devient « Rejoindre la
  liste d'attente » et l'inscription passe en file d'attente.

## Parcours 2 : confirmer ou annuler une inscription (lien reçu par e-mail)

- **URL** : `/reservations/confirm?token=…` (confirmer), `/reservations/cancel?token=…` (annuler)
- **Profil** : visiteur qui a reçu le lien dans son e-mail de confirmation.
- **Étapes** :
  - confirmer : ouvrir le lien. La validation se fait seule, sans bouton.
  - annuler : ouvrir le lien, saisir l'e-mail dans `data-testid="cancel-email"` (formulaire `data-testid="cancel-form"`),
    puis valider `data-testid="cancel-submit"` (« Annuler mon inscription »).
- **Résultat attendu** :
  - confirmation : « Inscription confirmée ! Vous recevrez un rappel avant la visite. » dans `data-testid="visit-result"`.
  - annulation : « Inscription annulée. Vous recevrez un email de confirmation. » dans `data-testid="visit-result"`.
  - e-mail incorrect : « Email incorrect. Réessayez. », affiché dans le formulaire d'annulation.
  - lien expiré ou erreur : message dans `data-testid="visit-error"`.

## Parcours 3 : file d'attente

- **URL** : `/reservations/accept-waitlist?token=…` (accepter une place), `/reservations/cancel-waitlist?token=…` (quitter la file)
- **Profil** : personne inscrite en file d'attente, qui a reçu un lien par e-mail quand une place se libère.
- **Étapes** :
  - accepter une place : ouvrir le lien. La validation se fait seule, sans bouton.
  - quitter la file : ouvrir le lien, valider `data-testid="waitlist-cancel-submit"` (« Quitter la file d'attente »).
- **Résultat attendu** :
  - place acceptée : « Place confirmée ! Votre inscription est validée. » dans `data-testid="visit-result"`.
  - offre expirée (plus de 24 h) : « Offre expirée (24H dépassées). La place a été proposée à la personne suivante. » dans `data-testid="visit-error"`.
  - sortie de la file : « Vous avez été retiré de la file d'attente. » dans `data-testid="visit-result"` ;
    si déjà retiré : « Vous étiez déjà retiré de la file d'attente. »

## Parcours 4 : effacer ses données personnelles (RGPD)

- **URL** : `/reservations/gdpr` (demande), `/reservations/gdpr-confirm?token=…` (confirmation)
- **Profil** : visiteur qui souhaite faire supprimer ses données.
- **Étapes** :
  1. Demander : ouvrir `/reservations/gdpr`, remplir le formulaire `data-testid="gdpr-form"`, valider `data-testid="gdpr-submit"`
     (« Recevoir l'email de confirmation »).
  2. Confirmer : depuis l'e-mail reçu, ouvrir le lien de confirmation et valider
     `data-testid="gdpr-confirm-submit"` (« Supprimer définitivement mes données »).
- **Résultat attendu** : « Vos données ont été supprimées. » dans `data-testid="visit-result"` ;
  lien expiré (plus de 24 h) : « Lien expiré (24h dépassées). Refaites une demande de suppression. » dans `data-testid="visit-error"`.

## Parcours 5 : portail guide

- **URL** : `/guide`
- **Profil** : guide de visite, avec un code d'accès.
- **Étapes** :
  1. Saisir le code dans `data-testid="guide-code-input"` (converti en majuscules), valider `data-testid="guide-code-submit"` (« Accéder »).
     Le code est conservé pour la session.
  2. Ouvrir une visite. Les boutons `data-testid="guide-export-csv"` (« Export CSV ») et
     `data-testid="guide-print"` (« Imprimer ») sont disponibles pour la visite ouverte.
- **Résultat attendu** : après connexion, le tableau de bord s'affiche ; l'export produit un
  fichier CSV des inscrits ; l'impression ouvre les feuilles de présence.
- **Hors carte** : la recherche d'un inscrit se fait depuis le tableau de bord
  (`GuideDashboard`), pas depuis cette page. Elle n'a pas encore d'identifiant.

## Parcours 6 : enregistrés

- **URL** : `/saved`
- **Profil** : visiteur. Les réservations et les lieux sont liés à son appareil. Une
  récupération par e-mail est proposée quand elle est nécessaire (champ `data-testid="saved-booking-email"`).
- **Étapes** : consulter la page `data-testid="saved-title"` (« Enregistrés ») et ses deux sections,
  `data-testid="saved-reservations-section"` (« Mes réservations ») et `data-testid="saved-places-section"` (« Lieux enregistrés »).
- **Résultat attendu** : les visites réservées et les lieux enregistrés s'affichent
  sous leurs titres respectifs.

## Parcours 7 : carte

- **URL** : `/map`
- **Profil** : visiteur, connecté ou non.
- **Étapes** : ouvrir la page, qui porte l'identifiant `data-testid="map-page"`.
- **Résultat attendu** : la carte se charge avec le fond de page et les lieux du parcours.
