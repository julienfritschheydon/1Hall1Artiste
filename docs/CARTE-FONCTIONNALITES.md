# Carte des fonctionnalités

Chaque parcours critique de l'application, avec son URL, le profil nécessaire,
les éléments à utiliser (identifiants `data-testid`) et le résultat attendu.

Un contrôle CI (`npm run check:carte`) vérifie que chaque identifiant cité ici
existe encore dans `src/`. Renommer ou supprimer un `data-testid` sans mettre
cette carte à jour fait donc échouer la CI.

Ce document est la première tranche du lot 5. Les autres parcours (file
d'attente, portail guide, favoris, carte) restent à décrire.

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

## Parcours 2 : suivre sa réservation (à compléter)

Non décrit : `/reservations/confirm`, `/reservations/cancel`, `/reservations/gdpr`.

## Parcours 3 : liste d'attente (à compléter)

Non décrit : `/reservations/accept-waitlist`, `/reservations/cancel-waitlist`.

## Parcours 4 : portail guide (à compléter)

Non décrit : `/guide`.
