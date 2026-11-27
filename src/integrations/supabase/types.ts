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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      automation_logs: {
        Row: {
          account_id: string | null
          broadcast_id: string | null
          campaign_id: string | null
          contact_id: string | null
          created_at: string
          error: string | null
          event_type: string
          id: string
          payload: Json
          status: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          broadcast_id?: string | null
          campaign_id?: string | null
          contact_id?: string | null
          created_at?: string
          error?: string | null
          event_type: string
          id?: string
          payload?: Json
          status: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          broadcast_id?: string | null
          campaign_id?: string | null
          contact_id?: string | null
          created_at?: string
          error?: string | null
          event_type?: string
          id?: string
          payload?: Json
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_logs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "instagram_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_logs_broadcast_id_fkey"
            columns: ["broadcast_id"]
            isOneToOne: false
            referencedRelation: "broadcasts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_logs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_logs_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      broadcasts: {
        Row: {
          account_id: string
          audience: string
          created_at: string
          failed_count: number
          id: string
          message: Json
          name: string
          sent_at: string | null
          sent_count: number
          status: string
          total_count: number
          user_id: string
        }
        Insert: {
          account_id: string
          audience?: string
          created_at?: string
          failed_count?: number
          id?: string
          message?: Json
          name: string
          sent_at?: string | null
          sent_count?: number
          status?: string
          total_count?: number
          user_id: string
        }
        Update: {
          account_id?: string
          audience?: string
          created_at?: string
          failed_count?: number
          id?: string
          message?: Json
          name?: string
          sent_at?: string | null
          sent_count?: number
          status?: string
          total_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "broadcasts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "instagram_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_leads: {
        Row: {
          account_id: string
          ai_handoff_at: string | null
          ai_handoff_reason: string | null
          analysis_due_at: string | null
          analysis_error: string | null
          analyzed_at: string | null
          answer_text: string | null
          answered_at: string | null
          campaign_id: string
          comment_id: string | null
          comment_text: string | null
          commented_at: string
          concerns: string[]
          contact_id: string
          created_at: string
          dm_error: string | null
          heat: string | null
          heat_reason: string | null
          id: string
          last_message: string | null
          last_message_at: string | null
          next_step: string | null
          public_reply_sent_at: string | null
          reply_due_at: string | null
          stage: string | null
          status: string
          steps_sent: string[]
          suggested_replies: Json
          tapped_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          ai_handoff_at?: string | null
          ai_handoff_reason?: string | null
          analysis_due_at?: string | null
          analysis_error?: string | null
          analyzed_at?: string | null
          answer_text?: string | null
          answered_at?: string | null
          campaign_id: string
          comment_id?: string | null
          comment_text?: string | null
          commented_at?: string
          concerns?: string[]
          contact_id: string
          created_at?: string
          dm_error?: string | null
          heat?: string | null
          heat_reason?: string | null
          id?: string
          last_message?: string | null
          last_message_at?: string | null
          next_step?: string | null
          public_reply_sent_at?: string | null
          reply_due_at?: string | null
          stage?: string | null
          status?: string
          steps_sent?: string[]
          suggested_replies?: Json
          tapped_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          ai_handoff_at?: string | null
          ai_handoff_reason?: string | null
          analysis_due_at?: string | null
          analysis_error?: string | null
          analyzed_at?: string | null
          answer_text?: string | null
          answered_at?: string | null
          campaign_id?: string
          comment_id?: string | null
          comment_text?: string | null
          commented_at?: string
          concerns?: string[]
          contact_id?: string
          created_at?: string
          dm_error?: string | null
          heat?: string | null
          heat_reason?: string | null
          id?: string
          last_message?: string | null
          last_message_at?: string | null
          next_step?: string | null
          public_reply_sent_at?: string | null
          reply_due_at?: string | null
          stage?: string | null
          status?: string
          steps_sent?: string[]
          suggested_replies?: Json
          tapped_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_leads_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "instagram_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_leads_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          account_id: string | null
          actions: Json
          created_at: string
          ends_at: string | null
          id: string
          is_active: boolean
          keywords: string[]
          match_mode: string
          media_ids: string[]
          name: string
          trigger_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          actions?: Json
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          keywords?: string[]
          match_mode?: string
          media_ids?: string[]
          name: string
          trigger_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          actions?: Json
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          keywords?: string[]
          match_mode?: string
          media_ids?: string[]
          name?: string
          trigger_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "instagram_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          account_id: string
          first_seen_at: string
          id: string
          igsid: string
          last_seen_at: string
          opted_out_at: string | null
          user_id: string
          username: string | null
        }
        Insert: {
          account_id: string
          first_seen_at?: string
          id?: string
          igsid: string
          last_seen_at?: string
          opted_out_at?: string | null
          user_id: string
          username?: string | null
        }
        Update: {
          account_id?: string
          first_seen_at?: string
          id?: string
          igsid?: string
          last_seen_at?: string
          opted_out_at?: string | null
          user_id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "instagram_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          account_id: string
          author: string
          contact_id: string
          created_at: string
          id: string
          kind: string
          mid: string | null
          text: string
          user_id: string
        }
        Insert: {
          account_id: string
          author: string
          contact_id: string
          created_at?: string
          id?: string
          kind?: string
          mid?: string | null
          text?: string
          user_id: string
        }
        Update: {
          account_id?: string
          author?: string
          contact_id?: string
          created_at?: string
          id?: string
          kind?: string
          mid?: string | null
          text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "instagram_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      instagram_accounts: {
        Row: {
          access_token_enc: string
          ai_enabled: boolean
          ai_model: string
          ai_system_prompt: string | null
          connected_at: string
          id: string
          ig_user_id: string
          status: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
          username: string
        }
        Insert: {
          access_token_enc: string
          ai_enabled?: boolean
          ai_model?: string
          ai_system_prompt?: string | null
          connected_at?: string
          id?: string
          ig_user_id: string
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          access_token_enc?: string
          ai_enabled?: boolean
          ai_model?: string
          ai_system_prompt?: string | null
          connected_at?: string
          id?: string
          ig_user_id?: string
          status?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      job_heartbeats: {
        Row: { job: string; last_run_at: string }
        Insert: { job: string; last_run_at?: string }
        Update: { job?: string; last_run_at?: string }
        Relationships: []
      }
      webhook_events: {
        Row: {
          event_key: string
          received_at: string
        }
        Insert: {
          event_key: string
          received_at?: string
        }
        Update: {
          event_key?: string
          received_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_due_analyses: {
        Args: { max_rows: number }
        Returns: {
          account_id: string
          ai_handoff_at: string | null
          ai_handoff_reason: string | null
          analysis_due_at: string | null
          analysis_error: string | null
          analyzed_at: string | null
          answer_text: string | null
          answered_at: string | null
          campaign_id: string
          comment_id: string | null
          comment_text: string | null
          commented_at: string
          concerns: string[]
          contact_id: string
          created_at: string
          dm_error: string | null
          heat: string | null
          heat_reason: string | null
          id: string
          last_message: string | null
          last_message_at: string | null
          next_step: string | null
          public_reply_sent_at: string | null
          reply_due_at: string | null
          stage: string | null
          status: string
          steps_sent: string[]
          suggested_replies: Json
          tapped_at: string | null
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_leads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_due_leads: {
        Args: { max_rows: number }
        Returns: {
          account_id: string
          ai_handoff_at: string | null
          ai_handoff_reason: string | null
          analysis_due_at: string | null
          analysis_error: string | null
          analyzed_at: string | null
          answer_text: string | null
          answered_at: string | null
          campaign_id: string
          comment_id: string | null
          comment_text: string | null
          commented_at: string
          concerns: string[]
          contact_id: string
          created_at: string
          dm_error: string | null
          heat: string | null
          heat_reason: string | null
          id: string
          last_message: string | null
          last_message_at: string | null
          next_step: string | null
          public_reply_sent_at: string | null
          reply_due_at: string | null
          stage: string | null
          status: string
          steps_sent: string[]
          suggested_replies: Json
          tapped_at: string | null
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_leads"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      is_instance_owner: { Args: { uid: string }; Returns: boolean }
      verify_cron_secret: { Args: { token: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
