/**
 * Database types for Shamanic Divers (Supabase / PostgreSQL).
 *
 * STOPGAP: produced from the migrated schema by a one-off script, in the same shape as
 * `supabase gen types typescript`. Once the local Supabase stack runs, regenerate with
 *   pnpm db:types   (supabase gen types typescript --local > src/types/database.ts)
 * Do not edit by hand.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      add_ons: {
        Row: {
          id: string
          code: string
          name: Json
          description: Json | null
          price_cents: number
          currency: string
          requires_filming_notice: boolean
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          code: string
          name: Json
          description?: Json | null
          price_cents: number
          currency?: string
          requires_filming_notice?: boolean
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          code?: string
          name?: Json
          description?: Json | null
          price_cents?: number
          currency?: string
          requires_filming_notice?: boolean
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_add_ons: {
        Row: {
          booking_id: string
          add_on_id: string
          quantity: number
          unit_price_cents: number
        }
        Insert: {
          booking_id: string
          add_on_id: string
          quantity?: number
          unit_price_cents: number
        }
        Update: {
          booking_id?: string
          add_on_id?: string
          quantity?: number
          unit_price_cents?: number
        }
        Relationships: [
          { foreignKeyName: "booking_add_ons_add_on_id_fkey"; columns: ["add_on_id"]; isOneToOne: false; referencedRelation: "add_ons"; referencedColumns: ["id"] },
          { foreignKeyName: "booking_add_ons_booking_id_fkey"; columns: ["booking_id"]; isOneToOne: false; referencedRelation: "bookings"; referencedColumns: ["id"] }
        ]
      }
      booking_divers: {
        Row: {
          id: string
          booking_id: string
          full_name: string
          cert_rank: number
          cert_agency: string | null
          created_at: string
        }
        Insert: {
          id?: string
          booking_id: string
          full_name: string
          cert_rank: number
          cert_agency?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          booking_id?: string
          full_name?: string
          cert_rank?: number
          cert_agency?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "booking_divers_booking_id_fkey"; columns: ["booking_id"]; isOneToOne: false; referencedRelation: "bookings"; referencedColumns: ["id"] },
          { foreignKeyName: "booking_divers_cert_rank_fkey"; columns: ["cert_rank"]; isOneToOne: false; referencedRelation: "cert_levels"; referencedColumns: ["rank"] }
        ]
      }
      bookings: {
        Row: {
          id: string
          reference: string
          user_id: string | null
          package_id: string
          tour_date: string
          pickup_time: string
          pickup_location: string | null
          pax: number
          briefing_language: Database["public"]["Enums"]["briefing_language"]
          ui_locale: string
          contact_name: string
          contact_email: string
          contact_phone: string | null
          notes: string | null
          status: Database["public"]["Enums"]["booking_status"]
          guide_id: string | null
          assignment_method: Database["public"]["Enums"]["assignment_method"] | null
          assigned_at: string | null
          subtotal_cents: number
          total_cents: number
          currency: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          paid_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          reference?: string
          user_id?: string | null
          package_id: string
          tour_date: string
          pickup_time?: string
          pickup_location?: string | null
          pax: number
          briefing_language: Database["public"]["Enums"]["briefing_language"]
          ui_locale?: string
          contact_name: string
          contact_email: string
          contact_phone?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          guide_id?: string | null
          assignment_method?: Database["public"]["Enums"]["assignment_method"] | null
          assigned_at?: string | null
          subtotal_cents?: number
          total_cents?: number
          currency?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          paid_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          reference?: string
          user_id?: string | null
          package_id?: string
          tour_date?: string
          pickup_time?: string
          pickup_location?: string | null
          pax?: number
          briefing_language?: Database["public"]["Enums"]["briefing_language"]
          ui_locale?: string
          contact_name?: string
          contact_email?: string
          contact_phone?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          guide_id?: string | null
          assignment_method?: Database["public"]["Enums"]["assignment_method"] | null
          assigned_at?: string | null
          subtotal_cents?: number
          total_cents?: number
          currency?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          paid_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "bookings_guide_id_fkey"; columns: ["guide_id"]; isOneToOne: false; referencedRelation: "guides"; referencedColumns: ["id"] },
          { foreignKeyName: "bookings_package_id_fkey"; columns: ["package_id"]; isOneToOne: false; referencedRelation: "packages"; referencedColumns: ["id"] },
          { foreignKeyName: "bookings_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "auth.users"; referencedColumns: ["id"] }
        ]
      }
      cert_levels: {
        Row: {
          rank: number
          code: string
          name: Json
        }
        Insert: {
          rank: number
          code: string
          name: Json
        }
        Update: {
          rank?: number
          code?: string
          name?: Json
        }
        Relationships: []
      }
      dive_sites: {
        Row: {
          id: string
          slug: string
          name: string
          zone: Database["public"]["Enums"]["zone_code"]
          site_type: Database["public"]["Enums"]["dive_site_type"]
          min_cert_rank: number
          max_depth_m: number | null
          summary: Json
          description: Json | null
          highlights: string[]
          requires_buoyancy_check: boolean
          buoyancy_notice: Json | null
          is_cenote: boolean | null
          filming_allowed: boolean | null
          requires_cave_guide: boolean | null
          verification_status: Database["public"]["Enums"]["verification_status"]
          source_urls: string[]
          validation_notes: string | null
          verified_at: string | null
          verified_by: string | null
          is_published: boolean
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          slug: string
          name: string
          zone: Database["public"]["Enums"]["zone_code"]
          site_type: Database["public"]["Enums"]["dive_site_type"]
          min_cert_rank: number
          max_depth_m?: number | null
          summary: Json
          description?: Json | null
          highlights?: string[]
          requires_buoyancy_check?: boolean
          buoyancy_notice?: Json | null
          is_cenote?: never
          filming_allowed?: never
          requires_cave_guide?: never
          verification_status?: Database["public"]["Enums"]["verification_status"]
          source_urls?: string[]
          validation_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
          is_published?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          slug?: string
          name?: string
          zone?: Database["public"]["Enums"]["zone_code"]
          site_type?: Database["public"]["Enums"]["dive_site_type"]
          min_cert_rank?: number
          max_depth_m?: number | null
          summary?: Json
          description?: Json | null
          highlights?: string[]
          requires_buoyancy_check?: boolean
          buoyancy_notice?: Json | null
          is_cenote?: never
          filming_allowed?: never
          requires_cave_guide?: never
          verification_status?: Database["public"]["Enums"]["verification_status"]
          source_urls?: string[]
          validation_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
          is_published?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "dive_sites_min_cert_rank_fkey"; columns: ["min_cert_rank"]; isOneToOne: false; referencedRelation: "cert_levels"; referencedColumns: ["rank"] },
          { foreignKeyName: "dive_sites_verified_by_fkey"; columns: ["verified_by"]; isOneToOne: false; referencedRelation: "auth.users"; referencedColumns: ["id"] }
        ]
      }
      fees: {
        Row: {
          id: string
          code: string
          name: Json
          description: Json | null
          zone: Database["public"]["Enums"]["zone_code"] | null
          amount_cents: number
          currency: string
          basis: string
          included_in_package: boolean | null
          verification_status: Database["public"]["Enums"]["verification_status"]
          source_urls: string[]
          validation_notes: string | null
          verified_at: string | null
          verified_by: string | null
          is_published: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          code: string
          name: Json
          description?: Json | null
          zone?: Database["public"]["Enums"]["zone_code"] | null
          amount_cents: number
          currency?: string
          basis: string
          included_in_package?: boolean | null
          verification_status?: Database["public"]["Enums"]["verification_status"]
          source_urls?: string[]
          validation_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
          is_published?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          code?: string
          name?: Json
          description?: Json | null
          zone?: Database["public"]["Enums"]["zone_code"] | null
          amount_cents?: number
          currency?: string
          basis?: string
          included_in_package?: boolean | null
          verification_status?: Database["public"]["Enums"]["verification_status"]
          source_urls?: string[]
          validation_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
          is_published?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "fees_verified_by_fkey"; columns: ["verified_by"]; isOneToOne: false; referencedRelation: "auth.users"; referencedColumns: ["id"] }
        ]
      }
      guide_time_off: {
        Row: {
          id: string
          guide_id: string
          starts_on: string
          ends_on: string
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          guide_id: string
          starts_on: string
          ends_on: string
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          guide_id?: string
          starts_on?: string
          ends_on?: string
          note?: string | null
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "guide_time_off_guide_id_fkey"; columns: ["guide_id"]; isOneToOne: false; referencedRelation: "guides"; referencedColumns: ["id"] }
        ]
      }
      guides: {
        Row: {
          id: string
          profile_id: string | null
          slug: string
          display_name: string
          title: string
          bio: Json | null
          photo_path: string | null
          languages: Database["public"]["Enums"]["briefing_language"][]
          zones: Database["public"]["Enums"]["zone_code"][]
          max_cert_rank: number
          is_cave_certified: boolean
          is_active: boolean
          assignment_weight: number
          assigned_count: number
          last_assigned_at: string | null
          created_at: string
          updated_at: string
          is_placeholder: boolean
        }
        Insert: {
          id?: string
          profile_id?: string | null
          slug: string
          display_name: string
          title?: string
          bio?: Json | null
          photo_path?: string | null
          languages: Database["public"]["Enums"]["briefing_language"][]
          zones: Database["public"]["Enums"]["zone_code"][]
          max_cert_rank: number
          is_cave_certified?: boolean
          is_active?: boolean
          assignment_weight?: number
          assigned_count?: number
          last_assigned_at?: string | null
          created_at?: string
          updated_at?: string
          is_placeholder?: boolean
        }
        Update: {
          id?: string
          profile_id?: string | null
          slug?: string
          display_name?: string
          title?: string
          bio?: Json | null
          photo_path?: string | null
          languages?: Database["public"]["Enums"]["briefing_language"][]
          zones?: Database["public"]["Enums"]["zone_code"][]
          max_cert_rank?: number
          is_cave_certified?: boolean
          is_active?: boolean
          assignment_weight?: number
          assigned_count?: number
          last_assigned_at?: string | null
          created_at?: string
          updated_at?: string
          is_placeholder?: boolean
        }
        Relationships: [
          { foreignKeyName: "guides_max_cert_rank_fkey"; columns: ["max_cert_rank"]; isOneToOne: false; referencedRelation: "cert_levels"; referencedColumns: ["rank"] },
          { foreignKeyName: "guides_profile_id_fkey"; columns: ["profile_id"]; isOneToOne: true; referencedRelation: "profiles"; referencedColumns: ["id"] }
        ]
      }
      package_sites: {
        Row: {
          package_id: string
          site_id: string
          dive_order: number
        }
        Insert: {
          package_id: string
          site_id: string
          dive_order?: number
        }
        Update: {
          package_id?: string
          site_id?: string
          dive_order?: number
        }
        Relationships: [
          { foreignKeyName: "package_sites_package_id_fkey"; columns: ["package_id"]; isOneToOne: false; referencedRelation: "packages"; referencedColumns: ["id"] },
          { foreignKeyName: "package_sites_site_id_fkey"; columns: ["site_id"]; isOneToOne: false; referencedRelation: "dive_sites"; referencedColumns: ["id"] }
        ]
      }
      packages: {
        Row: {
          id: string
          slug: string
          name: Json
          description: Json | null
          kind: Database["public"]["Enums"]["package_kind"]
          zone: Database["public"]["Enums"]["zone_code"]
          tank_count: number
          min_cert_rank: number
          price_cents: number
          currency: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          source_urls: string[]
          validation_notes: string | null
          verified_at: string | null
          verified_by: string | null
          is_published: boolean
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          slug: string
          name: Json
          description?: Json | null
          kind: Database["public"]["Enums"]["package_kind"]
          zone: Database["public"]["Enums"]["zone_code"]
          tank_count: number
          min_cert_rank: number
          price_cents: number
          currency?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          source_urls?: string[]
          validation_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
          is_published?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          slug?: string
          name?: Json
          description?: Json | null
          kind?: Database["public"]["Enums"]["package_kind"]
          zone?: Database["public"]["Enums"]["zone_code"]
          tank_count?: number
          min_cert_rank?: number
          price_cents?: number
          currency?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          source_urls?: string[]
          validation_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
          is_published?: boolean
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "packages_min_cert_rank_fkey"; columns: ["min_cert_rank"]; isOneToOne: false; referencedRelation: "cert_levels"; referencedColumns: ["rank"] },
          { foreignKeyName: "packages_verified_by_fkey"; columns: ["verified_by"]; isOneToOne: false; referencedRelation: "auth.users"; referencedColumns: ["id"] }
        ]
      }
      profiles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          full_name: string | null
          preferred_locale: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          role?: Database["public"]["Enums"]["app_role"]
          full_name?: string | null
          preferred_locale?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          full_name?: string | null
          preferred_locale?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "profiles_id_fkey"; columns: ["id"]; isOneToOne: true; referencedRelation: "auth.users"; referencedColumns: ["id"] }
        ]
      }
      stripe_events: {
        Row: {
          id: string
          type: string
          received_at: string
          processed_at: string | null
          payload: Json
        }
        Insert: {
          id: string
          type: string
          received_at?: string
          processed_at?: string | null
          payload: Json
        }
        Update: {
          id?: string
          type?: string
          received_at?: string
          processed_at?: string | null
          payload?: Json
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          id: boolean
          assignment_mode: Database["public"]["Enums"]["assignment_mode"]
          default_pickup_time: string
          updated_at: string
        }
        Insert: {
          id?: boolean
          assignment_mode?: Database["public"]["Enums"]["assignment_mode"]
          default_pickup_time?: string
          updated_at?: string
        }
        Update: {
          id?: boolean
          assignment_mode?: Database["public"]["Enums"]["assignment_mode"]
          default_pickup_time?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      guide_public_profiles: {
        Row: {
          id: string | null
          slug: string | null
          display_name: string | null
          title: string | null
          bio: Json | null
          photo_path: string | null
          languages: Database["public"]["Enums"]["briefing_language"][] | null
          zones: Database["public"]["Enums"]["zone_code"][] | null
          is_cave_certified: boolean | null
          max_cert_rank: number | null
        }
        Relationships: []
      }
      pending_validation: {
        Row: {
          entity: string | null
          id: string | null
          slug: string | null
          label: string | null
          verification_status: Database["public"]["Enums"]["verification_status"] | null
          validation_notes: string | null
          source_urls: string[] | null
        }
        Relationships: []
      }
    }
    Functions: {
      assign_guide_round_robin: { Args: { p_booking_id: string }; Returns: string | null }
      can_book: { Args: { p_package_id: string; p_cert_rank: number }; Returns: boolean }
      eligible_guides: { Args: { p_booking_id: string }; Returns: Database["public"]["Tables"]["guides"]["Row"][] }
      guide_is_free: { Args: { p_guide_id: string; p_booking_id: string }; Returns: boolean }
      guide_meets_hard_rules: { Args: { p_guide_id: string; p_booking_id: string }; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      is_localized: { Args: { p: Json }; Returns: boolean }
      package_min_cert_rank: { Args: { p_package_id: string }; Returns: number }
      package_requires_cave_guide: { Args: { p_package_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "customer" | "guide" | "admin"
      assignment_method: "auto" | "manual"
      assignment_mode: "auto_round_robin" | "manual_queue"
      booking_status: "pending_payment" | "paid_unassigned" | "auto_assigned_pending_confirmation" | "guide_assigned" | "completed" | "cancelled"
      briefing_language: "en" | "es"
      dive_site_type: "cenote_open" | "cenote_cavern" | "cenote_cave" | "cenote_deep" | "ocean_reef" | "ocean_wall" | "ocean_drift" | "ocean_wreck"
      package_kind: "first_dive" | "certified_dive"
      verification_status: "brochure" | "researched" | "client_verified"
      zone_code: "tulum" | "riviera_maya" | "cozumel"
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]

/** Certification ranks: 0 First Dive, 1 Open Water, 2 Advanced, 3 Cavern/Cave/Tech. */
export type CertRank = 0 | 1 | 2 | 3
/** UI locales. Dive briefings and guides are restricted to Enums<"briefing_language">. */
export type Locale = "en" | "es" | "fr" | "de" | "ru"
/** Localized JSONB text: "en" is mandatory, other locales optional. */
export type LocalizedText = { en: string } & Partial<Record<Exclude<Locale, "en">, string>>
