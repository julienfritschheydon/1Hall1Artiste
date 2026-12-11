-- =============================================================================
-- Migration 0002 — Alignement Matériel Ville de Nantes 2027
-- - Codes officiels du formulaire PRETMATERIEL_NONELEC_FML (01, 03, 05, 06, 20, 21)
-- - Suppression du matériel magasin uniquement (stand parapluie désactivé)
-- - 2 points de livraison Mairie par lieu (venues.delivery_point)
-- - Besoins matériel « hors artiste / collectif » (ex. 34 bancs Concerts Cour ovale)
-- - Métadonnées persistées du formulaire Ville de Nantes (editions.order_form_meta)
-- =============================================================================

-- 1. Numéro officiel Ville de Nantes sur le catalogue
ALTER TABLE public.equipment_items
  ADD COLUMN IF NOT EXISTS city_ref TEXT NOT NULL DEFAULT '';

-- Mise à jour des 6 articles livrables officiels
UPDATE public.equipment_items SET
  city_ref = '01',
  label = 'Table pliante',
  dimensions = '2 m × 0,70 m — 8 personnes',
  sort_order = 1,
  active = true
WHERE code = 'table';

UPDATE public.equipment_items SET
  city_ref = '03',
  label = 'Chaise pliante sans attache',
  dimensions = '',
  sort_order = 2,
  active = true
WHERE code = 'chaise';

UPDATE public.equipment_items SET
  city_ref = '05',
  label = 'Banc pliant',
  dimensions = '2 m — 4 personnes',
  sort_order = 3,
  active = true
WHERE code = 'banc';

UPDATE public.equipment_items SET
  city_ref = '06',
  label = 'Grille d''exposition',
  dimensions = '2 m × 1,20 m',
  sort_order = 4,
  active = true
WHERE code = 'grille';

UPDATE public.equipment_items SET
  city_ref = '20',
  label = 'Panneau paravent',
  dimensions = '2 m × 0,90 m',
  sort_order = 5,
  active = true
WHERE code = 'paravent';

UPDATE public.equipment_items SET
  city_ref = '21',
  label = 'Vitrine d''exposition',
  dimensions = 'hauteur 0,95 m × 1,30 m × 0,70 m',
  sort_order = 6,
  active = true
WHERE code = 'vitrine';

-- Désactiver le stand parapluie (exclusivement en magasin)
UPDATE public.equipment_items SET
  city_ref = '23',
  active = false
WHERE code = 'stand';

-- 2. Point de livraison Mairie sur chaque lieu (2 points de livraison par défaut)
ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS delivery_point TEXT NOT NULL DEFAULT 'Point 2';

-- Pré-affectation fidèle au tableau historique du Collectif
UPDATE public.venues
SET delivery_point = 'Point 1'
WHERE name ILIKE '%16 allée Duguay%'
   OR name ILIKE '%15 allée Duguay%'
   OR name ILIKE '%32 rue Kerv%'
   OR name ILIKE '%17 rue Kerv%'
   OR public_location_id IN ('allee-duguay-trouin-16', 'allee-duguay-trouin-15', 'rue-kervegan-32', 'rue-kervegan-17');

UPDATE public.venues
SET delivery_point = 'Point 2'
WHERE name ILIKE '%11 allée Duguay%'
   OR name ILIKE '%20 rue Kerv%'
   OR name ILIKE '%10 quai Turenne%'
   OR name ILIKE '%13 rue Kerv%'
   OR name ILIKE '%Cour ovale%'
   OR name ILIKE '%8 quai Turenne%'
   OR public_location_id IN ('allee-duguay-trouin-11', 'quai-turenne-10', 'quai-turenne-9-concert', 'quai-turenne-8');

-- 3. Besoins matériel « hors artiste / collectif » (ex: Concerts = 34 bancs)
CREATE TABLE IF NOT EXISTS public.venue_equipment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (edition_id, venue_id, label)
);

CREATE INDEX IF NOT EXISTS idx_venue_equipment_allocations_edition
  ON public.venue_equipment_allocations (edition_id, venue_id);

DROP TRIGGER IF EXISTS trg_venue_equipment_allocations_updated_at ON public.venue_equipment_allocations;
CREATE TRIGGER trg_venue_equipment_allocations_updated_at
  BEFORE UPDATE ON public.venue_equipment_allocations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.venue_equipment_allocations ENABLE ROW LEVEL SECURITY;

-- Pré-remplissage par défaut : 34 bancs pour les Concerts à la Cour ovale (modifiable par l'Orga)
INSERT INTO public.venue_equipment_allocations (edition_id, venue_id, label, items, notes)
SELECT
  e.id,
  v.id,
  'Concert',
  '{"banc": 34}'::jsonb,
  'Besoin collectif annuel pour les concerts dans la Cour ovale (modifiable).'
FROM public.editions e
JOIN public.venues v ON v.public_location_id = 'quai-turenne-9-concert'
WHERE e.year = 2027
ON CONFLICT (edition_id, venue_id, label) DO NOTHING;

-- 4. En-tête réutilisable du formulaire Ville de Nantes (stocké sur l'édition)
ALTER TABLE public.editions
  ADD COLUMN IF NOT EXISTS order_form_meta JSONB NOT NULL DEFAULT '{
    "organizationName": "Collectif Île Feydeau",
    "responsibleName": "",
    "responsiblePhone": "",
    "responsibleEmail": "",
    "delegateName": "",
    "delegatePhone": "",
    "delegateEmail": "",
    "prefectureNumber": "",
    "billingAddress": "",
    "insuranceNumber": "",
    "eventName": "1 Hall 1 Artiste",
    "eventLocation": "Île Feydeau, Nantes",
    "eventHoursStart": "10h00",
    "eventHoursEnd": "19h00",
    "recipientEmail": "DAEELE-Pret-Materiel@nantesmetropole.fr",
    "deliveryPoints": {
      "Point 1": {
        "label": "Point 1 — Secteur Duguay-Trouin / Kervégan",
        "storageAddress": "16 allée Duguay Trouin, 44000 Nantes"
      },
      "Point 2": {
        "label": "Point 2 — Secteur Quai Turenne / Cour ovale",
        "storageAddress": "8 quai Turenne, 44000 Nantes"
      }
    }
  }'::jsonb;
