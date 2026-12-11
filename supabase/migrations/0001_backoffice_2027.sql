-- =============================================================================
-- Migration 0001 : Socle Back-office 1 Hall 1 Artiste (Édition 2027+)
-- Conforme à docs/2027  Section administration et inscription et planning/PLAN-2027.md (§6)
-- + audit_logs, email_recovery_requests, sessions, venues.public_location_id
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper trigger updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. ÉDITIONS (dates clés réglables, jamais en dur)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.editions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year INTEGER NOT NULL UNIQUE CHECK (year BETWEEN 2025 AND 2100),
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'selection', 'planning', 'live', 'archived')),
  -- Source du programme public (/api/program) : bascule sans ressaisie
  program_source TEXT NOT NULL DEFAULT 'sheets'
    CHECK (program_source IN ('sheets', 'supabase')),
  -- Dates clés (§4.6)
  applications_open_at TIMESTAMPTZ,
  applications_close_at TIMESTAMPTZ,
  results_announcement_at TIMESTAMPTZ,
  placement_start_at TIMESTAMPTZ,
  equipment_open_at TIMESTAMPTZ,
  equipment_close_at TIMESTAMPTZ,
  prep_j30_at TIMESTAMPTZ,
  delivery_date DATE,
  festival_day1_date DATE,
  festival_day2_date DATE,
  return_date DATE,
  -- Réglages IA (Phase 7, désactivée par défaut)
  ai_settings JSONB NOT NULL DEFAULT '{
    "enabled": false,
    "prefill": false,
    "selection_summary": false,
    "placement_plan": false,
    "checklist_tailor": false,
    "assistant": false
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_editions_updated_at
  BEFORE UPDATE ON public.editions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. COMPTES (people), SESSIONS, CODES OTP, RÉCUPÉRATION D'E-MAIL
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  email_normalized TEXT GENERATED ALWAYS AS (lower(trim(email))) STORED,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  -- Un même compte peut cumuler plusieurs rôles (§5)
  roles TEXT[] NOT NULL DEFAULT ARRAY['artist']::TEXT[]
    CHECK (roles <@ ARRAY['artist', 'orga', 'referent']::TEXT[] AND cardinality(roles) > 0),
  preferred_channel TEXT NOT NULL DEFAULT 'push'
    CHECK (preferred_channel IN ('push', 'email')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_people_email_normalized
  ON public.people (email_normalized);

CREATE TRIGGER trg_people_updated_at
  BEFORE UPDATE ON public.people
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.login_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_normalized TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  consumed_at TIMESTAMPTZ,
  requested_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_login_codes_email_created
  ON public.login_codes (email_normalized, created_at DESC);

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_person_id ON public.sessions (person_id);

-- Micro-flux V4-Connexion : « Je n'ai plus accès à cet e-mail »
CREATE TABLE IF NOT EXISTS public.email_recovery_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  old_email TEXT NOT NULL,
  new_email TEXT NOT NULL,
  artist_name TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'resolved', 'rejected')),
  resolved_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 3. FICHES D'ARTISTES PÉRENNES (artist_profiles) & LIEN MULTI-COMPTES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.artist_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  proposition_type TEXT NOT NULL DEFAULT 'Exposition'
    CHECK (proposition_type IN (
      'Exposition',
      'Concert / musique',
      'Danse',
      'Conte / lecture',
      'Atelier',
      'Jeu / parcours',
      'Visite guidée',
      'Autre'
    )),
  discipline TEXT NOT NULL DEFAULT '',
  presentation TEXT NOT NULL DEFAULT '',
  photo_path TEXT,
  photo_credit TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  facebook TEXT NOT NULL DEFAULT '',
  other_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  past_editions INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  erasure_requested_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_artist_profiles_updated_at
  BEFORE UPDATE ON public.artist_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.artist_profile_members (
  artist_profile_id UUID NOT NULL REFERENCES public.artist_profiles(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (artist_profile_id, person_id)
);

CREATE INDEX IF NOT EXISTS idx_artist_profile_members_person
  ON public.artist_profile_members (person_id);

-- -----------------------------------------------------------------------------
-- 4. CANDIDATURES PAR ÉDITION (applications)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  artist_profile_id UUID NOT NULL REFERENCES public.artist_profiles(id) ON DELETE CASCADE,
  submitted_by_person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
  -- Coordonnées de contact pour cette édition
  contact_name TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  -- Étape 2 : travail 2027
  proposition_type TEXT NOT NULL DEFAULT 'Exposition',
  discipline TEXT NOT NULL DEFAULT '',
  expo_title TEXT NOT NULL DEFAULT '',
  artwork_format TEXT NOT NULL DEFAULT '',
  artwork_count INTEGER CHECK (artwork_count IS NULL OR artwork_count >= 0),
  dispositions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  desired_neighbor TEXT NOT NULL DEFAULT '',
  -- Étape 3 : disponibilités & logistique
  days_mode TEXT NOT NULL DEFAULT 'both'
    CHECK (days_mode IN ('sat', 'sun', 'both')),
  night_storage_needed BOOLEAN NOT NULL DEFAULT false,
  night_storage_details TEXT NOT NULL DEFAULT '',
  schedule_constraints TEXT NOT NULL DEFAULT '',
  message_to_orga TEXT NOT NULL DEFAULT '',
  -- Workflow de sélection
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'retained', 'maybe', 'rejected', 'withdrawn')),
  internal_note TEXT NOT NULL DEFAULT '',
  result_notified_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (edition_id, artist_profile_id)
);

CREATE INDEX IF NOT EXISTS idx_applications_edition_status
  ON public.applications (edition_id, status);

CREATE TRIGGER trg_applications_updated_at
  BEFORE UPDATE ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. LIEUX (venues), CONTRAINTES (venue_facts), ZONES (venue_zones)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Lien direct vers src/data/locations.ts (ex: 'quai-turenne-8') pour /api/program
  public_location_id TEXT UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 3 CHECK (capacity >= 0),
  is_concert_venue BOOLEAN NOT NULL DEFAULT false,
  referent_person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_venues_updated_at
  BEFORE UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.venue_facts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  category TEXT NOT NULL
    CHECK (category IN ('lighting', 'power', 'hanging', 'access', 'night', 'sound', 'other')),
  label TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  requires_electricity BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_venue_facts_venue ON public.venue_facts (venue_id);

CREATE TABLE IF NOT EXISTS public.venue_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  max_artists INTEGER NOT NULL DEFAULT 1 CHECK (max_artists >= 1),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_venue_zones_venue ON public.venue_zones (venue_id);

-- -----------------------------------------------------------------------------
-- 6. PLACEMENTS (placements)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.placements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE REFERENCES public.applications(id) ON DELETE CASCADE,
  venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
  venue_zone_id UUID REFERENCES public.venue_zones(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'proposed'
    CHECK (status IN ('proposed', 'confirmed', 'question')),
  proposed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_placements_venue ON public.placements (venue_id);

CREATE TRIGGER trg_placements_updated_at
  BEFORE UPDATE ON public.placements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. CONCERTS (concert_slots, slot_bookings)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.concert_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
  day_code TEXT NOT NULL CHECK (day_code IN ('sat', 'sun')),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (edition_id, venue_id, day_code, start_time)
);

CREATE TABLE IF NOT EXISTS public.slot_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  concert_slot_id UUID NOT NULL REFERENCES public.concert_slots(id) ON DELETE CASCADE,
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'chosen'
    CHECK (status IN ('chosen', 'validated', 'refused', 'cancelled')),
  orga_note TEXT NOT NULL DEFAULT '',
  validated_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  validated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Anti-double réservation : un créneau ne peut avoir qu'un seul booking actif
CREATE UNIQUE INDEX IF NOT EXISTS uq_slot_bookings_active_slot
  ON public.slot_bookings (concert_slot_id)
  WHERE status IN ('chosen', 'validated');

CREATE INDEX IF NOT EXISTS idx_slot_bookings_application
  ON public.slot_bookings (application_id);

CREATE TRIGGER trg_slot_bookings_updated_at
  BEFORE UPDATE ON public.slot_bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. MATÉRIEL (equipment_items, equipment_requests, orders, handovers)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.equipment_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  dimensions TEXT NOT NULL DEFAULT '',
  city_stock INTEGER NOT NULL DEFAULT 0 CHECK (city_stock >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_equipment_items_updated_at
  BEFORE UPDATE ON public.equipment_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.equipment_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE REFERENCES public.applications(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'custom'
    CHECK (mode IN ('same', 'none', 'custom')),
  -- Format JSONB : { "table": 1, "chaise": 2, "grille": 3 }
  requested_items JSONB NOT NULL DEFAULT '{}'::jsonb,
  granted_items JSONB,
  needs_electricity BOOLEAN NOT NULL DEFAULT false,
  comment TEXT NOT NULL DEFAULT '',
  submitted_at TIMESTAMPTZ,
  arbitrated_at TIMESTAMPTZ,
  arbitrated_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_equipment_requests_updated_at
  BEFORE UPDATE ON public.equipment_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL UNIQUE REFERENCES public.editions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'frozen', 'sent')),
  frozen_at TIMESTAMPTZ,
  frozen_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  pdf_path TEXT,
  recipient_email TEXT NOT NULL DEFAULT '',
  sent_at TIMESTAMPTZ,
  sent_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  venue_id UUID NOT NULL REFERENCES public.venues(id) ON DELETE RESTRICT,
  -- NULL pour une livraison globale de la Ville au lieu (vendredi)
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE,
  phase TEXT NOT NULL CHECK (phase IN ('delivery', 'pickup', 'return')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'artist_declared', 'confirmed', 'discrepancy', 'resolved')),
  items_expected JSONB NOT NULL DEFAULT '{}'::jsonb,
  items_actual JSONB NOT NULL DEFAULT '{}'::jsonb,
  artist_declared_at TIMESTAMPTZ,
  artist_declared_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  artist_note TEXT NOT NULL DEFAULT '',
  referent_confirmed_at TIMESTAMPTZ,
  referent_confirmed_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  discrepancy_type TEXT CHECK (discrepancy_type IS NULL OR discrepancy_type IN ('missing', 'damaged', 'other')),
  discrepancy_note TEXT NOT NULL DEFAULT '',
  discrepancy_photo_path TEXT,
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_handovers_edition_venue_phase
  ON public.handovers (edition_id, venue_id, phase);

CREATE TRIGGER trg_handovers_updated_at
  BEFORE UPDATE ON public.handovers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 9. DÉROULÉ, TÂCHES, CHECKLISTS J-30, NOTIFICATIONS, PUSH
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  target_role TEXT NOT NULL CHECK (target_role IN ('artist', 'referent', 'orga')),
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('date', 'event')),
  trigger_date_field TEXT,
  trigger_offset_days INTEGER NOT NULL DEFAULT 0,
  trigger_event TEXT,
  action_label TEXT NOT NULL DEFAULT '',
  action_route TEXT NOT NULL DEFAULT '',
  reminder_after_days INTEGER,
  email_fallback_after_days INTEGER,
  alert_orga_after_days INTEGER,
  notification_template TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (edition_id, code)
);

CREATE TRIGGER trg_workflow_steps_updated_at
  BEFORE UPDATE ON public.workflow_steps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_step_id UUID NOT NULL REFERENCES public.workflow_steps(id) ON DELETE CASCADE,
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE,
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'done', 'overdue', 'skipped')),
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  reminders_sent INTEGER NOT NULL DEFAULT 0,
  last_reminded_at TIMESTAMPTZ,
  email_fallback_sent_at TIMESTAMPTZ,
  orga_alerted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (workflow_step_id, person_id, application_id, venue_id)
);

CREATE INDEX IF NOT EXISTS idx_tasks_person_status ON public.tasks (person_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_edition_status ON public.tasks (edition_id, status);

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.checklist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  venue_fact_id UUID REFERENCES public.venue_facts(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  checked BOOLEAN NOT NULL DEFAULT false,
  checked_at TIMESTAMPTZ,
  orga_reviewed BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_checklist_items_application
  ON public.checklist_items (application_id);

CREATE TRIGGER trg_checklist_items_updated_at
  BEFORE UPDATE ON public.checklist_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_person
  ON public.push_subscriptions (person_id);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES public.people(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('push', 'email')),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'failed')),
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  action_url TEXT NOT NULL DEFAULT '',
  provider_message_id TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_person_created
  ON public.notifications (person_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 10. MESSAGERIE UNIFIÉE (conversations, messages)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID NOT NULL REFERENCES public.editions(id) ON DELETE CASCADE,
  artist_profile_id UUID REFERENCES public.artist_profiles(id) ON DELETE CASCADE,
  -- NULL pour un e-mail entrant non encore rattaché (« à classer », L6.2)
  unassigned_email TEXT,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unread_by_orga INTEGER NOT NULL DEFAULT 0,
  unread_by_artist INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (edition_id, artist_profile_id)
);

CREATE INDEX IF NOT EXISTS idx_conversations_edition_last
  ON public.conversations (edition_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  author_person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
  author_role TEXT NOT NULL CHECK (author_role IN ('artist', 'orga', 'referent', 'system', 'assistant')),
  source TEXT NOT NULL DEFAULT 'app' CHECK (source IN ('app', 'email')),
  context_screen TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  external_email_url TEXT,
  external_message_id TEXT UNIQUE,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON public.messages (conversation_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- 11. JOURNAL IA (Phase 7) & JOURNAL D'AUDIT (transversal)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id UUID REFERENCES public.editions(id) ON DELETE CASCADE,
  suggestion_type TEXT NOT NULL
    CHECK (suggestion_type IN ('prefill', 'selection_summary', 'placement_plan', 'checklist_tailor', 'assistant')),
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id UUID,
  input_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  output_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  decision TEXT NOT NULL DEFAULT 'pending'
    CHECK (decision IN ('pending', 'accepted', 'edited', 'rejected')),
  decided_by UUID REFERENCES public.people(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_person_id UUID REFERENCES public.people(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id);

-- -----------------------------------------------------------------------------
-- 12. ROW LEVEL SECURITY (fermé par défaut côté client, contrôle serveur strict)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'editions', 'people', 'login_codes', 'sessions', 'email_recovery_requests',
      'artist_profiles', 'artist_profile_members', 'applications',
      'venues', 'venue_facts', 'venue_zones', 'placements',
      'concert_slots', 'slot_bookings',
      'equipment_items', 'equipment_requests', 'orders', 'handovers',
      'workflow_steps', 'tasks', 'checklist_items',
      'push_subscriptions', 'notifications',
      'conversations', 'messages',
      'ai_suggestions', 'audit_logs'
    ])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 13. SUPABASE STORAGE BUCKETS (idempotent)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('program-media', 'program-media', true),
  ('backoffice-private', 'backoffice-private', false)
ON CONFLICT (id) DO NOTHING;
