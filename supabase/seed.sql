-- =============================================================================
-- Seed de démo & données initiales 2027 (idempotent)
-- Reprend les exemples exacts des maquettes V4 (Claire Mahé, 8 quai Turenne, etc.)
-- =============================================================================

-- 1. Édition 2027 (dates du §4.6 — modifiables en base, jamais en dur)
INSERT INTO public.editions (
  id, year, label, status, program_source,
  applications_open_at, applications_close_at, results_announcement_at,
  placement_start_at, equipment_open_at, equipment_close_at, prep_j30_at,
  delivery_date, festival_day1_date, festival_day2_date, return_date
) VALUES (
  '00000000-0000-4000-8000-000000002027',
  2027,
  'Édition 2027',
  'open',
  'sheets',
  '2027-02-01T08:00:00+01:00',
  '2027-02-28T23:59:59+01:00',
  '2027-03-31T18:00:00+02:00',
  '2027-04-01T09:00:00+02:00',
  '2027-04-01T09:00:00+02:00',
  '2027-04-15T23:59:59+02:00',
  '2027-08-20T09:00:00+02:00',
  '2027-09-18',
  '2027-09-19',
  '2027-09-20',
  '2027-09-21'
) ON CONFLICT (year) DO NOTHING;

-- 2. Comptes de démo (Orga, Référente, Artistes)
INSERT INTO public.people (id, email, full_name, phone, roles) VALUES
  ('00000000-0000-4000-8001-000000000001', 'orga@1hall1artiste.fr', 'Équipe Orga', '06 00 00 00 01', ARRAY['orga', 'artist', 'referent']),
  ('00000000-0000-4000-8001-000000000002', 'helene.d@exemple.fr', 'Hélène D.', '06 11 22 33 44', ARRAY['referent']),
  ('00000000-0000-4000-8001-000000000003', 'claire.mahe@exemple.fr', 'Claire Mahé', '06 12 34 56 78', ARRAY['artist']),
  ('00000000-0000-4000-8001-000000000004', 'tom.riviere@exemple.fr', 'Tom Rivière', '06 23 45 67 89', ARRAY['artist']),
  ('00000000-0000-4000-8001-000000000005', 'ines.garnier@exemple.fr', 'Inès Garnier', '06 34 56 78 90', ARRAY['artist']),
  ('00000000-0000-4000-8001-000000000006', 'label.diva@exemple.fr', 'Chorale Label Diva', '06 45 67 89 01', ARRAY['artist'])
ON CONFLICT (id) DO NOTHING;

-- 3. Fiches d'artistes pérennes (dont multi-fiches pour Claire Mahé)
INSERT INTO public.artist_profiles (
  id, slug, display_name, proposition_type, discipline, presentation,
  website, instagram, past_editions
) VALUES
  (
    '00000000-0000-4000-8002-000000000001',
    'claire-mahe',
    'Claire Mahé',
    'Exposition',
    'Peinture',
    'Peintre nantaise, je travaille l''huile et le pastel autour des façades et des cours de l''île Feydeau.',
    'https://clairemahe-peinture.fr',
    '@claire.mahe.peinture',
    ARRAY[2025, 2026]
  ),
  (
    '00000000-0000-4000-8002-000000000002',
    'atelier-lune-rousse',
    'Atelier Lune Rousse',
    'Atelier',
    'Gravure & carnet',
    'Ateliers de gravure sur tétrapak et carnets de croquis autour du patrimoine nantais.',
    '',
    '@atelier.lunerousse',
    ARRAY[2026]
  ),
  (
    '00000000-0000-4000-8002-000000000003',
    'tom-riviere',
    'Tom Rivière',
    'Exposition',
    'Photographie',
    'Photographie argentique des bords de Loire et des cours intérieures.',
    '',
    '@tom.riviere.photo',
    ARRAY[2026]
  ),
  (
    '00000000-0000-4000-8002-000000000004',
    'ines-garnier',
    'Inès Garnier',
    'Exposition',
    'Céramique',
    'Pièces en grès inspirées des mascarons et ferronneries du XVIIIe siècle.',
    '',
    '@ines.garnier.ceramique',
    ARRAY[2026]
  ),
  (
    '00000000-0000-4000-8002-000000000005',
    'chorale-label-diva',
    'Chorale Label Diva',
    'Concert / musique',
    'Chorale',
    'Ensemble vocal nantais, répertoire pop et polyphonies du monde.',
    '',
    '@labeldiva.nantes',
    ARRAY[2026]
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.artist_profile_members (artist_profile_id, person_id, is_primary) VALUES
  ('00000000-0000-4000-8002-000000000001', '00000000-0000-4000-8001-000000000003', true),
  ('00000000-0000-4000-8002-000000000002', '00000000-0000-4000-8001-000000000003', true),
  ('00000000-0000-4000-8002-000000000003', '00000000-0000-4000-8001-000000000004', true),
  ('00000000-0000-4000-8002-000000000004', '00000000-0000-4000-8001-000000000005', true),
  ('00000000-0000-4000-8002-000000000005', '00000000-0000-4000-8001-000000000006', true)
ON CONFLICT DO NOTHING;

-- 4. Lieux de démo (mappés sur public_location_id de src/data/locations.ts)
INSERT INTO public.venues (id, public_location_id, name, address, capacity, is_concert_venue, referent_person_id) VALUES
  ('00000000-0000-4000-8003-000000000001', 'quai-turenne-8', '8 quai Turenne', '8 allée Turenne / 9 rue Kervégan, Nantes', 3, false, '00000000-0000-4000-8001-000000000002'),
  ('00000000-0000-4000-8003-000000000002', 'quai-turenne-9-concert', 'Cour ovale', '9 quai Turenne / 11 rue Kervégan, Nantes', 4, true, '00000000-0000-4000-8001-000000000001'),
  ('00000000-0000-4000-8003-000000000003', 'quai-turenne-10', '10 quai Turenne', '10 allée Turenne, Nantes', 3, false, NULL),
  ('00000000-0000-4000-8003-000000000004', 'rue-kervegan-32', '32 rue Kervégan', '32 rue Kervégan, Nantes', 3, false, NULL)
ON CONFLICT (public_location_id) DO NOTHING;

INSERT INTO public.venue_facts (id, venue_id, category, label, details, requires_electricity, sort_order) VALUES
  ('00000000-0000-4000-8004-000000000001', '00000000-0000-4000-8003-000000000001', 'lighting', 'Lumière sur minuterie', 'L''éclairage du hall s''éteint toutes les 3 minutes. Prévoir votre propre éclairage d''appoint.', false, 1),
  ('00000000-0000-4000-8004-000000000002', '00000000-0000-4000-8003-000000000001', 'power', 'Prise éloignée', 'Une seule prise au fond du couloir : prévoir une rallonge de 10 m et du gaffer.', true, 2),
  ('00000000-0000-4000-8004-000000000003', '00000000-0000-4000-8003-000000000001', 'hanging', 'Pas de perçage dans les murs', 'Immeuble classé : accrochage uniquement sur grilles ou paravents.', false, 3),
  ('00000000-0000-4000-8004-000000000004', '00000000-0000-4000-8003-000000000001', 'access', '3 marches à l''entrée', 'Pas de rampe côté quai ; accès plus plat côté rue Kervégan.', false, 4),
  ('00000000-0000-4000-8004-000000000005', '00000000-0000-4000-8003-000000000001', 'night', 'Hall non surveillé la nuit', 'Démonter le samedi soir ou demander un stockage chez un voisin.', false, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.venue_zones (id, venue_id, name, description, max_artists, sort_order) VALUES
  ('00000000-0000-4000-8005-000000000001', '00000000-0000-4000-8003-000000000001', 'Entrée côté quai', 'Lumineux, passage direct depuis le quai Turenne.', 1, 1),
  ('00000000-0000-4000-8005-000000000002', '00000000-0000-4000-8003-000000000001', 'Couloir central', 'Mur long pour grilles, éclairage d''appoint recommandé.', 1, 2),
  ('00000000-0000-4000-8005-000000000003', '00000000-0000-4000-8003-000000000001', 'Fond de cour', 'Espace calme, proche de la prise électrique.', 1, 3)
ON CONFLICT (id) DO NOTHING;

-- 5. Catalogue mobilier par défaut (modifiable par l'orga, L4.1)
INSERT INTO public.equipment_items (code, label, dimensions, city_stock, sort_order) VALUES
  ('table', 'Table pliante', '', 20, 1),
  ('chaise', 'Chaise pliante', '', 80, 2),
  ('banc', 'Banc pliant', '', 40, 3),
  ('grille', 'Grille d''exposition', '1,20 × 2 m', 16, 4),
  ('paravent', 'Panneau paravent', '', 12, 5),
  ('vitrine', 'Vitrine d''exposition', '', 6, 6),
  ('stand', 'Stand parapluie', '2 × 2 m, avec lests', 4, 7)
ON CONFLICT (code) DO NOTHING;

-- 6. Créneaux concerts 2027 (7/jour × 2 jours = 14 créneaux, §3)
INSERT INTO public.concert_slots (edition_id, venue_id, day_code, start_time, end_time, sort_order)
SELECT
  '00000000-0000-4000-8000-000000002027',
  '00000000-0000-4000-8003-000000000002',
  d.day_code,
  s.start_t::TIME,
  s.end_t::TIME,
  s.ord
FROM (VALUES ('sat'), ('sun')) AS d(day_code)
CROSS JOIN (VALUES
  (1, '14:00', '14:30'),
  (2, '14:45', '15:15'),
  (3, '15:30', '16:00'),
  (4, '16:15', '16:45'),
  (5, '17:00', '17:30'),
  (6, '17:45', '18:15'),
  (7, '18:30', '19:00')
) AS s(ord, start_t, end_t)
ON CONFLICT (edition_id, venue_id, day_code, start_time) DO NOTHING;

-- 7. Les 12 étapes par défaut du déroulé 2027 (V4-Orga-Deroule, L2.2)
INSERT INTO public.workflow_steps (
  edition_id, code, title, target_role, trigger_type, trigger_date_field,
  trigger_offset_days, trigger_event, action_label, action_route,
  reminder_after_days, email_fallback_after_days, alert_orga_after_days,
  notification_template, sort_order
) VALUES
  ('00000000-0000-4000-8000-000000002027', 'application_received', 'Candidature reçue', 'artist', 'event', NULL, 0, 'application_submitted', 'Accusé de réception', '/artiste/candidature/envoyee', NULL, NULL, NULL, '{prénom}, votre candidature 2027 est bien reçue.', 1),
  ('00000000-0000-4000-8000-000000002027', 'confirm_venue', 'Confirmer son lieu', 'artist', 'event', NULL, 0, 'placement_proposed', 'Confirmer ou poser une question sur le lieu', '/artiste/lieu', 7, 3, 10, '{prénom}, votre lieu est choisi : {lieu}. Confirmez en un clic.', 2),
  ('00000000-0000-4000-8000-000000002027', 'choose_concert_slot', 'Choisir son créneau', 'artist', 'event', NULL, 0, 'concert_retained', 'Choisir un créneau de 30 min', '/artiste/creneau', 7, 3, 10, '{prénom}, choisissez votre créneau de concert pour 2027.', 3),
  ('00000000-0000-4000-8000-000000002027', 'request_equipment', 'Commander son matériel', 'artist', 'date', 'equipment_open_at', 0, NULL, 'Déclarer son besoin en matériel', '/artiste/materiel', 7, 3, 12, '{prénom}, commandez votre matériel avant le {date}.', 4),
  ('00000000-0000-4000-8000-000000002027', 'equipment_granted', 'Matériel accordé', 'artist', 'event', NULL, 0, 'order_frozen', 'Consulter le matériel accordé', '/artiste/accueil', NULL, 3, NULL, '{prénom}, votre matériel est confirmé : {matériel}.', 5),
  ('00000000-0000-4000-8000-000000002027', 'prep_j30', 'Préparer l''installation', 'artist', 'date', 'prep_j30_at', 0, NULL, 'Cocher les points tirés des contraintes du hall', '/artiste/preparer', 20, 3, 25, '{prénom}, préparez votre installation au {lieu}.', 6),
  ('00000000-0000-4000-8000-000000002027', 'recap_j7', 'Récap J-7', 'artist', 'date', 'festival_day1_date', -7, NULL, 'Consulter le récapitulatif pratique', '/artiste/accueil', NULL, 1, NULL, '{prénom}, J-7 ! Retrouvez vos horaires, votre lieu ({lieu}) et votre référent ({référent}).', 7),
  ('00000000-0000-4000-8000-000000002027', 'hall_sheet', 'Feuille de hall', 'referent', 'date', 'festival_day1_date', -7, NULL, 'Consulter la feuille de hall', '/referent', NULL, 1, NULL, '{prénom}, la feuille du {lieu} est prête pour le week-end.', 8),
  ('00000000-0000-4000-8000-000000002027', 'city_delivery', 'Livraison Mairie', 'referent', 'date', 'delivery_date', 0, NULL, 'Cocher le matériel reçu', '/referent', NULL, 1, NULL, '{prénom}, réception de la livraison Mairie au {lieu} aujourd''hui.', 9),
  ('00000000-0000-4000-8000-000000002027', 'pickup_equipment', 'Récupérer son matériel', 'artist', 'date', 'festival_day1_date', 0, NULL, 'Déclarer son matériel récupéré', '/artiste/jour-j', NULL, NULL, NULL, '{prénom}, déclarez la récupération de votre matériel auprès de {référent}.', 10),
  ('00000000-0000-4000-8000-000000002027', 'return_equipment', 'Tout rendre', 'artist', 'date', 'festival_day2_date', 0, NULL, 'Déclarer son matériel rendu', '/artiste/jour-j', NULL, NULL, NULL, '{prénom}, pensez à déclarer votre matériel rendu avant de partir.', 11),
  ('00000000-0000-4000-8000-000000002027', 'missing_returns', 'Retours manquants', 'orga', 'date', 'return_date', 0, NULL, 'Traiter les écarts et envoyer le bilan à la Ville', '/orga/materiel/retours', NULL, 1, NULL, 'Bilan des retours matériel prêt à vérifier avant restitution à la Ville.', 12)
ON CONFLICT (edition_id, code) DO NOTHING;
