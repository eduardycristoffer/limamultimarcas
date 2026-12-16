export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      app_secrets: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          admin_notes: string | null
          asaas_invoice_url: string | null
          asaas_payment_id: string | null
          balance_cents: number
          canceled_at: string | null
          capi_purchase_sent_at: string | null
          cep: string | null
          city: string | null
          client_ip: string | null
          client_user_agent: string | null
          cod_method: string | null
          color: string | null
          complement: string | null
          created_at: string
          customer_cpf: string
          customer_email: string
          customer_name: string
          customer_phone: string
          delivered_at: string | null
          delivery_method: string
          deposit_cents: number
          deposit_paid_at: string | null
          discount_cents: number
          distance_km: number | null
          district: string | null
          fbc: string | null
          fbp: string | null
          freight_cents: number
          freight_mode: string | null
          id: string
          installment_count: number | null
          meta_event_id: string | null
          number: string | null
          order_number: string
          paid_at: string | null
          payment_method: string
          pix_copy_paste: string | null
          product_name: string
          product_slug: string
          public_token: string
          quantity: number
          src: string | null
          status: string
          stock_reserved: boolean
          store_slug: string | null
          street: string | null
          subtotal_cents: number
          total_cents: number
          tracking_consent: boolean
          uf: string | null
          unit_price_cents: number
          updated_at: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          vega_status: string | null
          vega_transaction_token: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          asaas_invoice_url?: string | null
          asaas_payment_id?: string | null
          balance_cents?: number
          canceled_at?: string | null
          capi_purchase_sent_at?: string | null
          cep?: string | null
          city?: string | null
          client_ip?: string | null
          client_user_agent?: string | null
          cod_method?: string | null
          color?: string | null
          complement?: string | null
          created_at?: string
          customer_cpf: string
          customer_email: string
          customer_name: string
          customer_phone: string
          delivered_at?: string | null
          delivery_method: string
          deposit_cents?: number
          deposit_paid_at?: string | null
          discount_cents?: number
          distance_km?: number | null
          district?: string | null
          fbc?: string | null
          fbp?: string | null
          freight_cents?: number
          freight_mode?: string | null
          id?: string
          installment_count?: number | null
          meta_event_id?: string | null
          number?: string | null
          order_number: string
          paid_at?: string | null
          payment_method: string
          pix_copy_paste?: string | null
          product_name: string
          product_slug: string
          public_token: string
          quantity: number
          src?: string | null
          status: string
          stock_reserved?: boolean
          store_slug?: string | null
          street?: string | null
          subtotal_cents: number
          total_cents: number
          tracking_consent?: boolean
          uf?: string | null
          unit_price_cents: number
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          vega_status?: string | null
          vega_transaction_token?: string | null
        }
        Update: {
          admin_notes?: string | null
          asaas_invoice_url?: string | null
          asaas_payment_id?: string | null
          balance_cents?: number
          canceled_at?: string | null
          capi_purchase_sent_at?: string | null
          cep?: string | null
          city?: string | null
          client_ip?: string | null
          client_user_agent?: string | null
          cod_method?: string | null
          color?: string | null
          complement?: string | null
          created_at?: string
          customer_cpf?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          delivered_at?: string | null
          delivery_method?: string
          deposit_cents?: number
          deposit_paid_at?: string | null
          discount_cents?: number
          distance_km?: number | null
          district?: string | null
          fbc?: string | null
          fbp?: string | null
          freight_cents?: number
          freight_mode?: string | null
          id?: string
          installment_count?: number | null
          meta_event_id?: string | null
          number?: string | null
          order_number?: string
          paid_at?: string | null
          payment_method?: string
          pix_copy_paste?: string | null
          product_name?: string
          product_slug?: string
          public_token?: string
          quantity?: number
          src?: string | null
          status?: string
          stock_reserved?: boolean
          store_slug?: string | null
          street?: string | null
          subtotal_cents?: number
          total_cents?: number
          tracking_consent?: boolean
          uf?: string | null
          unit_price_cents?: number
          updated_at?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          vega_status?: string | null
          vega_transaction_token?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          price_cents: number
          slug: string
          stock: number
          updated_at: string
          vega_checkout_url: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          price_cents: number
          slug: string
          stock?: number
          updated_at?: string
          vega_checkout_url?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          price_cents?: number
          slug?: string
          stock?: number
          updated_at?: string
          vega_checkout_url?: string | null
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          key: string
          window_start?: string
        }
        Update: {
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      store_sales: {
        Row: {
          city: string
          created_at: string
          created_by: string | null
          id: string
          product_slug: string
          quantity: number
          sold_at: string
          store_slug: string | null
          uf: string
        }
        ComputedFields: never
        Insert: {
          city: string
          created_at?: string
          created_by?: string | null
          id?: string
          product_slug: string
          quantity?: number
          sold_at?: string
          store_slug?: string | null
          uf: string
        }
        Update: {
          city?: string
          created_at?: string
          created_by?: string | null
          id?: string
          product_slug?: string
          quantity?: number
          sold_at?: string
          store_slug?: string | null
          uf?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          asaas_env: string
          card_enabled: boolean
          clarity_id: string
          cod_enabled: boolean
          cod_methods: string[]
          delivery_estimate_text: string
          deposit_cents: number
          extra_km_price_cents: number | null
          free_shipping_radius_km: number
          id: number
          installment_rates: NonNullable<Json>
          installments_max: number
          meta_pixel_id: string
          meta_test_event_code: string
          pay_on_delivery_max_km: number
          pix_enabled: boolean
          road_factor: number
          site_url: string
          updated_at: string
          vega_base_url: string
          vega_domain: string
          whatsapp_number: string
        }
        ComputedFields: never
        Insert: {
          asaas_env?: string
          card_enabled?: boolean
          clarity_id?: string
          cod_enabled?: boolean
          cod_methods?: string[]
          delivery_estimate_text?: string
          deposit_cents?: number
          extra_km_price_cents?: number | null
          free_shipping_radius_km?: number
          id?: number
          installment_rates?: NonNullable<Json>
          installments_max?: number
          meta_pixel_id?: string
          meta_test_event_code?: string
          pay_on_delivery_max_km?: number
          pix_enabled?: boolean
          road_factor?: number
          site_url?: string
          updated_at?: string
          vega_base_url?: string
          vega_domain?: string
          whatsapp_number?: string
        }
        Update: {
          asaas_env?: string
          card_enabled?: boolean
          clarity_id?: string
          cod_enabled?: boolean
          cod_methods?: string[]
          delivery_estimate_text?: string
          deposit_cents?: number
          extra_km_price_cents?: number | null
          free_shipping_radius_km?: number
          id?: number
          installment_rates?: NonNullable<Json>
          installments_max?: number
          meta_pixel_id?: string
          meta_test_event_code?: string
          pay_on_delivery_max_km?: number
          pix_enabled?: boolean
          road_factor?: number
          site_url?: string
          updated_at?: string
          vega_base_url?: string
          vega_domain?: string
          whatsapp_number?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      visitor_events: {
        Row: {
          created_at: string
          id: number
          label: string | null
          path: string | null
          type: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          label?: string | null
          path?: string | null
          type: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: never
          label?: string | null
          path?: string | null
          type?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visitor_events_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      visitors: {
        Row: {
          automated: boolean
          cep: string | null
          checkout_step: number | null
          city: string | null
          color: string | null
          complement: string | null
          contacted_at: string | null
          contacted_by: string | null
          country: string | null
          created_at: string
          delivery_method: string | null
          device: string | null
          district: string | null
          email: string | null
          funnel: number
          id: string
          interacted: boolean
          is_staff: boolean
          landing_path: string | null
          last_path: string | null
          last_seen_at: string
          name: string | null
          number: string | null
          order_number: string | null
          pageviews: number
          payment_method: string | null
          phone: string | null
          product_slug: string | null
          referrer: string | null
          seconds: number
          source: string | null
          street: string | null
          uf: string | null
          utm: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          automated?: boolean
          cep?: string | null
          checkout_step?: number | null
          city?: string | null
          color?: string | null
          complement?: string | null
          contacted_at?: string | null
          contacted_by?: string | null
          country?: string | null
          created_at?: string
          delivery_method?: string | null
          device?: string | null
          district?: string | null
          email?: string | null
          funnel?: number
          id: string
          interacted?: boolean
          is_staff?: boolean
          landing_path?: string | null
          last_path?: string | null
          last_seen_at?: string
          name?: string | null
          number?: string | null
          order_number?: string | null
          pageviews?: number
          payment_method?: string | null
          phone?: string | null
          product_slug?: string | null
          referrer?: string | null
          seconds?: number
          source?: string | null
          street?: string | null
          uf?: string | null
          utm?: NonNullable<Json>
        }
        Update: {
          automated?: boolean
          cep?: string | null
          checkout_step?: number | null
          city?: string | null
          color?: string | null
          complement?: string | null
          contacted_at?: string | null
          contacted_by?: string | null
          country?: string | null
          created_at?: string
          delivery_method?: string | null
          device?: string | null
          district?: string | null
          email?: string | null
          funnel?: number
          id?: string
          interacted?: boolean
          is_staff?: boolean
          landing_path?: string | null
          last_path?: string | null
          last_seen_at?: string
          name?: string | null
          number?: string | null
          order_number?: string | null
          pageviews?: number
          payment_method?: string | null
          phone?: string | null
          product_slug?: string | null
          referrer?: string | null
          seconds?: number
          source?: string | null
          street?: string | null
          uf?: string | null
          utm?: NonNullable<Json>
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          created_at: string
          id: string
          order_number: string | null
          payload: NonNullable<Json>
          result: string
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_number?: string | null
          payload: NonNullable<Json>
          result: string
          source: string
        }
        Update: {
          created_at?: string
          id?: string
          order_number?: string | null
          payload?: NonNullable<Json>
          result?: string
          source?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_stock: {
        Args: { _delta: number; _slug: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hit_rate_limit: {
        Args: { _key: string; _max: number; _window_seconds: number }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "vendedor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "vendedor"],
    },
  },
} as const
