
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "add_ons": {
                  Row: {
                    "code": string,"created_at": string,"currency": string,"description": Json | null,"id": string,"is_active": boolean,"name": NonNullable<Json>,"price_cents": number,"requires_filming_notice": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"currency"?: string,"description"?: Json | null,"id"?: string,"is_active"?: boolean,"name": NonNullable<Json>,"price_cents": number,"requires_filming_notice"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"currency"?: string,"description"?: Json | null,"id"?: string,"is_active"?: boolean,"name"?: NonNullable<Json>,"price_cents"?: number,"requires_filming_notice"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"booking_add_ons": {
                  Row: {
                    "add_on_id": string,"booking_id": string,"quantity": number,"unit_price_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "add_on_id": string,"booking_id": string,"quantity"?: number,"unit_price_cents": number
                  }
                  Update: {
                    "add_on_id"?: string,"booking_id"?: string,"quantity"?: number,"unit_price_cents"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_add_ons_add_on_id_fkey"
      columns: ["add_on_id"]
isOneToOne: false
      referencedRelation: "add_ons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_add_ons_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"booking_divers": {
                  Row: {
                    "booking_id": string,"cert_agency": string | null,"cert_rank": number,"created_at": string,"full_name": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_id": string,"cert_agency"?: string | null,"cert_rank": number,"created_at"?: string,"full_name": string,"id"?: string
                  }
                  Update: {
                    "booking_id"?: string,"cert_agency"?: string | null,"cert_rank"?: number,"created_at"?: string,"full_name"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "booking_divers_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "booking_divers_cert_rank_fkey"
      columns: ["cert_rank"]
isOneToOne: false
      referencedRelation: "cert_levels"
      referencedColumns: ["rank"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "assigned_at": string | null,"assignment_method": Database["public"]['Enums']["assignment_method"] | null,"briefing_language": Database["public"]['Enums']["briefing_language"],"contact_email": string,"contact_name": string,"contact_phone": string | null,"created_at": string,"currency": string,"guide_id": string | null,"id": string,"notes": string | null,"package_id": string,"paid_at": string | null,"pax": number,"pickup_location": string | null,"pickup_time": string,"reference": string,"status": Database["public"]['Enums']["booking_status"],"stripe_checkout_session_id": string | null,"stripe_payment_intent_id": string | null,"subtotal_cents": number,"total_cents": number,"tour_date": string,"ui_locale": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string | null,"assignment_method"?: Database["public"]['Enums']["assignment_method"] | null,"briefing_language": Database["public"]['Enums']["briefing_language"],"contact_email": string,"contact_name": string,"contact_phone"?: string | null,"created_at"?: string,"currency"?: string,"guide_id"?: string | null,"id"?: string,"notes"?: string | null,"package_id": string,"paid_at"?: string | null,"pax": number,"pickup_location"?: string | null,"pickup_time"?: string,"reference"?: string,"status"?: Database["public"]['Enums']["booking_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"subtotal_cents"?: number,"total_cents"?: number,"tour_date": string,"ui_locale"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "assigned_at"?: string | null,"assignment_method"?: Database["public"]['Enums']["assignment_method"] | null,"briefing_language"?: Database["public"]['Enums']["briefing_language"],"contact_email"?: string,"contact_name"?: string,"contact_phone"?: string | null,"created_at"?: string,"currency"?: string,"guide_id"?: string | null,"id"?: string,"notes"?: string | null,"package_id"?: string,"paid_at"?: string | null,"pax"?: number,"pickup_location"?: string | null,"pickup_time"?: string,"reference"?: string,"status"?: Database["public"]['Enums']["booking_status"],"stripe_checkout_session_id"?: string | null,"stripe_payment_intent_id"?: string | null,"subtotal_cents"?: number,"total_cents"?: number,"tour_date"?: string,"ui_locale"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_guide_id_fkey"
      columns: ["guide_id"]
isOneToOne: false
      referencedRelation: "guide_public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_guide_id_fkey"
      columns: ["guide_id"]
isOneToOne: false
      referencedRelation: "guides"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bookings_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    }
                  ]
                },"cert_levels": {
                  Row: {
                    "code": string,"name": NonNullable<Json>,"rank": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"name": NonNullable<Json>,"rank": number
                  }
                  Update: {
                    "code"?: string,"name"?: NonNullable<Json>,"rank"?: number
                  }
                  Relationships: [
                    
                  ]
                },"dive_sites": {
                  Row: {
                    "buoyancy_notice": Json | null,"created_at": string,"description": Json | null,"filming_allowed": boolean | null,"highlights": (string)[],"id": string,"is_cenote": boolean | null,"is_published": boolean,"max_depth_m": number | null,"min_cert_rank": number,"name": string,"requires_buoyancy_check": boolean,"requires_cave_guide": boolean | null,"site_type": Database["public"]['Enums']["dive_site_type"],"slug": string,"sort_order": number,"source_urls": (string)[],"summary": NonNullable<Json>,"updated_at": string,"validation_notes": string | null,"verification_status": Database["public"]['Enums']["verification_status"],"verified_at": string | null,"verified_by": string | null,"zone": Database["public"]['Enums']["zone_code"]
                  }
                  ComputedFields: never
                  Insert: {
                    "buoyancy_notice"?: Json | null,"created_at"?: string,"description"?: Json | null,"filming_allowed"?: never,"highlights"?: (string)[],"id"?: string,"is_cenote"?: never,"is_published"?: boolean,"max_depth_m"?: number | null,"min_cert_rank": number,"name": string,"requires_buoyancy_check"?: boolean,"requires_cave_guide"?: never,"site_type": Database["public"]['Enums']["dive_site_type"],"slug": string,"sort_order"?: number,"source_urls"?: (string)[],"summary": NonNullable<Json>,"updated_at"?: string,"validation_notes"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"zone": Database["public"]['Enums']["zone_code"]
                  }
                  Update: {
                    "buoyancy_notice"?: Json | null,"created_at"?: string,"description"?: Json | null,"filming_allowed"?: never,"highlights"?: (string)[],"id"?: string,"is_cenote"?: never,"is_published"?: boolean,"max_depth_m"?: number | null,"min_cert_rank"?: number,"name"?: string,"requires_buoyancy_check"?: boolean,"requires_cave_guide"?: never,"site_type"?: Database["public"]['Enums']["dive_site_type"],"slug"?: string,"sort_order"?: number,"source_urls"?: (string)[],"summary"?: NonNullable<Json>,"updated_at"?: string,"validation_notes"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"zone"?: Database["public"]['Enums']["zone_code"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "dive_sites_min_cert_rank_fkey"
      columns: ["min_cert_rank"]
isOneToOne: false
      referencedRelation: "cert_levels"
      referencedColumns: ["rank"]
    }
                  ]
                },"fees": {
                  Row: {
                    "amount_cents": number,"basis": string,"code": string,"created_at": string,"currency": string,"description": Json | null,"id": string,"included_in_package": boolean | null,"is_published": boolean,"name": NonNullable<Json>,"source_urls": (string)[],"updated_at": string,"validation_notes": string | null,"verification_status": Database["public"]['Enums']["verification_status"],"verified_at": string | null,"verified_by": string | null,"zone": Database["public"]['Enums']["zone_code"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"basis": string,"code": string,"created_at"?: string,"currency"?: string,"description"?: Json | null,"id"?: string,"included_in_package"?: boolean | null,"is_published"?: boolean,"name": NonNullable<Json>,"source_urls"?: (string)[],"updated_at"?: string,"validation_notes"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"zone"?: Database["public"]['Enums']["zone_code"] | null
                  }
                  Update: {
                    "amount_cents"?: number,"basis"?: string,"code"?: string,"created_at"?: string,"currency"?: string,"description"?: Json | null,"id"?: string,"included_in_package"?: boolean | null,"is_published"?: boolean,"name"?: NonNullable<Json>,"source_urls"?: (string)[],"updated_at"?: string,"validation_notes"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"zone"?: Database["public"]['Enums']["zone_code"] | null
                  }
                  Relationships: [
                    
                  ]
                },"guide_time_off": {
                  Row: {
                    "created_at": string,"ends_on": string,"guide_id": string,"id": string,"note": string | null,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on": string,"guide_id": string,"id"?: string,"note"?: string | null,"starts_on": string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string,"guide_id"?: string,"id"?: string,"note"?: string | null,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "guide_time_off_guide_id_fkey"
      columns: ["guide_id"]
isOneToOne: false
      referencedRelation: "guide_public_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "guide_time_off_guide_id_fkey"
      columns: ["guide_id"]
isOneToOne: false
      referencedRelation: "guides"
      referencedColumns: ["id"]
    }
                  ]
                },"guides": {
                  Row: {
                    "assigned_count": number,"assignment_weight": number,"bio": Json | null,"created_at": string,"display_name": string,"id": string,"is_active": boolean,"is_cave_certified": boolean,"is_placeholder": boolean,"languages": (Database["public"]['Enums']["briefing_language"])[],"last_assigned_at": string | null,"max_cert_rank": number,"photo_path": string | null,"profile_id": string | null,"slug": string,"title": string,"updated_at": string,"zones": (Database["public"]['Enums']["zone_code"])[]
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_count"?: number,"assignment_weight"?: number,"bio"?: Json | null,"created_at"?: string,"display_name": string,"id"?: string,"is_active"?: boolean,"is_cave_certified"?: boolean,"is_placeholder"?: boolean,"languages": (Database["public"]['Enums']["briefing_language"])[],"last_assigned_at"?: string | null,"max_cert_rank": number,"photo_path"?: string | null,"profile_id"?: string | null,"slug": string,"title"?: string,"updated_at"?: string,"zones": (Database["public"]['Enums']["zone_code"])[]
                  }
                  Update: {
                    "assigned_count"?: number,"assignment_weight"?: number,"bio"?: Json | null,"created_at"?: string,"display_name"?: string,"id"?: string,"is_active"?: boolean,"is_cave_certified"?: boolean,"is_placeholder"?: boolean,"languages"?: (Database["public"]['Enums']["briefing_language"])[],"last_assigned_at"?: string | null,"max_cert_rank"?: number,"photo_path"?: string | null,"profile_id"?: string | null,"slug"?: string,"title"?: string,"updated_at"?: string,"zones"?: (Database["public"]['Enums']["zone_code"])[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "guides_max_cert_rank_fkey"
      columns: ["max_cert_rank"]
isOneToOne: false
      referencedRelation: "cert_levels"
      referencedColumns: ["rank"]
    },{
      foreignKeyName: "guides_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"package_sites": {
                  Row: {
                    "dive_order": number,"package_id": string,"site_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dive_order"?: number,"package_id": string,"site_id": string
                  }
                  Update: {
                    "dive_order"?: number,"package_id"?: string,"site_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "package_sites_package_id_fkey"
      columns: ["package_id"]
isOneToOne: false
      referencedRelation: "packages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "package_sites_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "dive_sites"
      referencedColumns: ["id"]
    }
                  ]
                },"packages": {
                  Row: {
                    "created_at": string,"currency": string,"description": Json | null,"id": string,"is_published": boolean,"kind": Database["public"]['Enums']["package_kind"],"min_cert_rank": number,"name": NonNullable<Json>,"price_cents": number,"slug": string,"sort_order": number,"source_urls": (string)[],"tank_count": number,"updated_at": string,"validation_notes": string | null,"verification_status": Database["public"]['Enums']["verification_status"],"verified_at": string | null,"verified_by": string | null,"zone": Database["public"]['Enums']["zone_code"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency"?: string,"description"?: Json | null,"id"?: string,"is_published"?: boolean,"kind": Database["public"]['Enums']["package_kind"],"min_cert_rank": number,"name": NonNullable<Json>,"price_cents": number,"slug": string,"sort_order"?: number,"source_urls"?: (string)[],"tank_count": number,"updated_at"?: string,"validation_notes"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"zone": Database["public"]['Enums']["zone_code"]
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"description"?: Json | null,"id"?: string,"is_published"?: boolean,"kind"?: Database["public"]['Enums']["package_kind"],"min_cert_rank"?: number,"name"?: NonNullable<Json>,"price_cents"?: number,"slug"?: string,"sort_order"?: number,"source_urls"?: (string)[],"tank_count"?: number,"updated_at"?: string,"validation_notes"?: string | null,"verification_status"?: Database["public"]['Enums']["verification_status"],"verified_at"?: string | null,"verified_by"?: string | null,"zone"?: Database["public"]['Enums']["zone_code"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "packages_min_cert_rank_fkey"
      columns: ["min_cert_rank"]
isOneToOne: false
      referencedRelation: "cert_levels"
      referencedColumns: ["rank"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"id": string,"preferred_locale": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"id": string,"preferred_locale"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"preferred_locale"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stripe_events": {
                  Row: {
                    "id": string,"payload": NonNullable<Json>,"processed_at": string | null,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"payload": NonNullable<Json>,"processed_at"?: string | null,"received_at"?: string,"type": string
                  }
                  Update: {
                    "id"?: string,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"system_settings": {
                  Row: {
                    "assignment_mode": Database["public"]['Enums']["assignment_mode"],"default_pickup_time": string,"id": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_mode"?: Database["public"]['Enums']["assignment_mode"],"default_pickup_time"?: string,"id"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "assignment_mode"?: Database["public"]['Enums']["assignment_mode"],"default_pickup_time"?: string,"id"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "guide_public_profiles": {
                  Row: {
                    "bio": Json | null,"display_name": string,"id": string,"is_cave_certified": boolean,"languages": (Database["public"]['Enums']["briefing_language"])[],"max_cert_rank": number,"photo_path": string | null,"slug": string,"title": string,"zones": (Database["public"]['Enums']["zone_code"])[]
                  }
                  ComputedFields: never
                  Insert: {
                           "bio"?: Json | null,"display_name"?: string | null,"id"?: string | null,"is_cave_certified"?: boolean | null,"languages"?: (Database["public"]['Enums']["briefing_language"])[] | null,"max_cert_rank"?: number | null,"photo_path"?: string | null,"slug"?: string | null,"title"?: string | null,"zones"?: (Database["public"]['Enums']["zone_code"])[] | null
                         }
                        Update: {
                           "bio"?: Json | null,"display_name"?: string | null,"id"?: string | null,"is_cave_certified"?: boolean | null,"languages"?: (Database["public"]['Enums']["briefing_language"])[] | null,"max_cert_rank"?: number | null,"photo_path"?: string | null,"slug"?: string | null,"title"?: string | null,"zones"?: (Database["public"]['Enums']["zone_code"])[] | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "guides_max_cert_rank_fkey"
      columns: ["max_cert_rank"]
isOneToOne: false
      referencedRelation: "cert_levels"
      referencedColumns: ["rank"]
    }
                  ]
                },"pending_validation": {
                  Row: {
                    "entity": string | null,"id": string | null,"label": string | null,"slug": string | null,"source_urls": (string)[] | null,"validation_notes": string | null,"verification_status": Database["public"]['Enums']["verification_status"] | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "assign_guide_round_robin":
{ Args: { "p_booking_id": string }; Returns: string
                           },
"can_book":
{ Args: { "p_cert_rank": number,"p_package_id": string }; Returns: boolean
                           },
"can_book_group":
{ Args: { "p_cert_ranks": (number)[],"p_package_id": string }; Returns: boolean
                           },
"catalog_packages":
{ Args: { "p_cert"?: number,"p_package_slug"?: string,"p_site_slug"?: string }; Returns: {
              "currency": string,"description": Json,"id": string,"is_delicate": boolean,"kind": Database["public"]['Enums']["package_kind"],"locked": boolean,"min_cert_rank": number,"name": Json,"no_filming": boolean,"price_cents": number,"requires_cave_guide": boolean,"site_slugs": (string)[],"slug": string,"sort_order": number,"tank_count": number,"zone": Database["public"]['Enums']["zone_code"]
            }[]
                           },
"catalog_sites":
{ Args: { "p_cert"?: number,"p_site_slug"?: string }; Returns: {
              "buoyancy_notice": Json,"description": Json,"highlights": (string)[],"id": string,"is_delicate": boolean,"locked": boolean,"max_depth_m": number,"min_cert_rank": number,"name": string,"no_filming": boolean,"requires_cave_guide": boolean,"site_type": Database["public"]['Enums']["dive_site_type"],"slug": string,"sort_order": number,"summary": Json,"zone": Database["public"]['Enums']["zone_code"]
            }[]
                           },
"eligible_guides":
{ Args: { "p_booking_id": string }; Returns: {
              "assigned_count": number,
"assignment_weight": number,
"bio": Json | null,
"created_at": string,
"display_name": string,
"id": string,
"is_active": boolean,
"is_cave_certified": boolean,
"is_placeholder": boolean,
"languages": (Database["public"]['Enums']["briefing_language"])[],
"last_assigned_at": string | null,
"max_cert_rank": number,
"photo_path": string | null,
"profile_id": string | null,
"slug": string,
"title": string,
"updated_at": string,
"zones": (Database["public"]['Enums']["zone_code"])[]
            }[]
                          SetofOptions: {
        from: "*"
        to: "guides"
        isOneToOne: false
        isSetofReturn: true
      } },
"guide_is_free":
{ Args: { "p_booking_id": string,"p_guide_id": string }; Returns: boolean
                           },
"guide_meets_hard_rules":
{ Args: { "p_booking_id": string,"p_guide_id": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_localized":
{ Args: { "p": Json }; Returns: boolean
                           },
"package_min_cert_rank":
{ Args: { "p_package_id": string }; Returns: number
                           },
"package_requires_cave_guide":
{ Args: { "p_package_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "app_role": "customer"|"guide"|"admin","assignment_method": "auto"|"manual","assignment_mode": "auto_round_robin"|"manual_queue","booking_status": "pending_payment"|"paid_unassigned"|"auto_assigned_pending_confirmation"|"guide_assigned"|"completed"|"cancelled","briefing_language": "en"|"es","dive_site_type": "cenote_open"|"cenote_cavern"|"cenote_cave"|"cenote_deep"|"ocean_reef"|"ocean_wall"|"ocean_drift"|"ocean_wreck","package_kind": "first_dive"|"certified_dive","verification_status": "brochure"|"researched"|"client_verified","zone_code": "tulum"|"riviera_maya"|"cozumel"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["customer", "guide", "admin"],"assignment_method": ["auto", "manual"],"assignment_mode": ["auto_round_robin", "manual_queue"],"booking_status": ["pending_payment", "paid_unassigned", "auto_assigned_pending_confirmation", "guide_assigned", "completed", "cancelled"],"briefing_language": ["en", "es"],"dive_site_type": ["cenote_open", "cenote_cavern", "cenote_cave", "cenote_deep", "ocean_reef", "ocean_wall", "ocean_drift", "ocean_wreck"],"package_kind": ["first_dive", "certified_dive"],"verification_status": ["brochure", "researched", "client_verified"],"zone_code": ["tulum", "riviera_maya", "cozumel"]
          }
        }
} as const
