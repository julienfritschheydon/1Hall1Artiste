# Carte des fonctionnalités

Chaque parcours critique de l'application, avec son URL, le profil nécessaire,
les éléments à utiliser (identifiants `data-testid`) et le résultat attendu.

Un contrôle CI (`npm run check:carte`) vérifie que chaque identifiant cité ici
existe encore dans `src/`. Renommer ou supprimer un `data-testid` sans mettre
cette carte à jour fait donc échouer la CI.

Les parcours 2 à 6 sont décrits à partir du code, sans identifiant `data-testid`
pour l'instant : leurs éléments sont désignés par leur texte visible. Ajouter des
identifiants à ces parcours fera l'objet d'une tranche suivante.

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

- **URL** : `/reservations/confirm` (confirmer), `/reservations/cancel` (annuler)
- **Profil** : visiteur qui a reçu le lien dans son e-mail de confirmation. Le lien porte un jeton.
- **Étapes** : ouvrir le lien. La page valide ou annule l'inscription sans autre saisie
  pour la confirmation ; pour l'annulation, saisir l'adresse e-mail puis valider
  (bouton « Annulation de votre inscription »).
- **Résultat attendu** :
  - confirmation : « Inscription confirmée ! Vous recevrez un rappel avant la visite. »
  - annulation : « Inscription annulée. Vous recevrez un email de confirmation. » ;
    e-mail incorrect : « Email incorrect. Réessayez. »
  - lien expiré : « Lien expiré. Votre inscription a été annulée. Vous pouvez vous réinscrire. »
  - déjà traité : « Cette inscription a déjà été traitée. » Renvoi vers l'onglet « Enregistrés ».

## Parcours 3 : file d'attente

- **URL** : `/reservations/accept-waitlist` (accepter une place), `/reservations/cancel-waitlist` (quitter la file)
- **Profil** : personne inscrite en file d'attente, qui a reçu un lien par e-mail quand une place se libère.
- **Étapes** :
  - accepter : ouvrir le lien, valider « Acceptation de votre place ».
  - quitter : ouvrir le lien, valider « Annulation file d'attente ».
- **Résultat attendu** :
  - place acceptée : « Place confirmée ! Votre inscription est validée. »
  - offre expirée (plus de 24 h) : « Offre expirée (24H dépassées). La place a été proposée à la personne suivante. »
  - sortie de la file : « Vous avez été retiré de la file d'attente. » ; déjà retiré : « Vous étiez déjà retiré de la file d'attente. »

## Parcours 4 : effacer ses données personnelles (RGPD)

- **URL** : `/reservations/gdpr` (demande), `/reservations/gdpr-confirm` (confirmation)
- **Profil** : visiteur qui souhaite faire supprimer ses données. La demande passe par un lien reçu par e-mail.
- **Étapes** : ouvrir le lien de demande, valider le bouton de suppression (variante destructive) ;
  ouvrir le lien de confirmation, valider « Suppression de mes données ».
- **Résultat attendu** : « Vos données ont été supprimées. » ; lien expiré (plus de 24 h) :
  « Lien expiré (24h dépassées). Refaites une demande de suppression. »

## Parcours 5 : portail guide (visites et inscrits)

- **URL** : `/guide`
- **Profil** : guide de visite, avec un code d'accès. Le code est demandé à l'entrée
  (champ « Entrez votre code ») puis conservé pour la session.
- **Étapes** : saisir le code ; consulter le tableau de bord ; ouvrir une visite ;
  rechercher un inscrit ; exporter en CSV ou imprimer les feuilles de présence
  (boutons « Export CSV » et « Imprimer »).
- **Résultat attendu** : la liste des inscrits de la visite s'affiche ; l'export produit
  un fichier CSV ; l'impression ouvre les feuilles de présence.

## Parcours 6 : enregistrés (réservations et lieux)

- **URL** : `/saved`
- **Profil** : visiteur. Les réservations et favoris sont liés à son appareil ; une
  récupération par e-mail est proposée (champ « Votre email »).
- **Étapes** : consulter « Mes réservations » et « Lieux enregistrés ».
- **Résultat attendu** : les visites réservées et les lieux enregistrés s'affichent
  sous leurs titres respectifs.

## Parcours 7 : carte et parcours de l'île

- **URL** : `/map`
- **Profil** : visiteur, connecté ou non.
- **Étapes** : consulter la carte ; ouvrir le parcours « Parcours Île Feydeau ».
- **Résultat attendu** : la carte se charge avec les lieux du parcours.
