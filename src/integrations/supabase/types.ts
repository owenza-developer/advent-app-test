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
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          detail: Json
          entity_id: string | null
          entity_type: string | null
          id: string
          new_status: string | null
          previous_status: string | null
          reason: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          detail?: Json
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          new_status?: string | null
          previous_status?: string | null
          reason?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          detail?: Json
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          new_status?: string | null
          previous_status?: string | null
          reason?: string | null
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          messages: Json
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          messages?: Json
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          messages?: Json
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_limits: {
        Row: {
          key: string
          updated_at: string
          value: number
        }
        Insert: {
          key: string
          updated_at?: string
          value: number
        }
        Update: {
          key?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      call_sessions: {
        Row: {
          caller_id: string
          conversation_id: string | null
          ended_at: string | null
          id: string
          kind: string
          room_url: string
          started_at: string
          status: string
        }
        Insert: {
          caller_id: string
          conversation_id?: string | null
          ended_at?: string | null
          id?: string
          kind: string
          room_url: string
          started_at?: string
          status?: string
        }
        Update: {
          caller_id?: string
          conversation_id?: string | null
          ended_at?: string | null
          id?: string
          kind?: string
          room_url?: string
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_sessions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      churches: {
        Row: {
          avatar_url: string | null
          conference_id: string | null
          cover_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          district_id: string | null
          id: string
          location: string | null
          name: string
        }
        Insert: {
          avatar_url?: string | null
          conference_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          district_id?: string | null
          id?: string
          location?: string | null
          name: string
        }
        Update: {
          avatar_url?: string | null
          conference_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          district_id?: string | null
          id?: string
          location?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "churches_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "churches_district_id_fkey"
            columns: ["district_id"]
            isOneToOne: false
            referencedRelation: "districts"
            referencedColumns: ["id"]
          },
        ]
      }
      conferences: {
        Row: {
          avatar_url: string | null
          cover_url: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
        }
        Insert: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      content_reports: {
        Row: {
          admin_notes: string | null
          created_at: string
          detail: string | null
          entity_id: string
          entity_type: string
          id: string
          reason: string
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          target_user_id: string | null
        }
        Insert: {
          admin_notes?: string | null
          created_at?: string
          detail?: string | null
          entity_id: string
          entity_type: string
          id?: string
          reason: string
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_user_id?: string | null
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          detail?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          reason?: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_user_id?: string | null
        }
        Relationships: []
      }
      conversation_members: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          last_read_at: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string
          group_id: string | null
          id: string
          kind: string
          last_message_at: string
          title: string | null
        }
        Insert: {
          created_at?: string
          created_by: string
          group_id?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          title?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          group_id?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_usage: {
        Row: {
          created_at: string
          day: string
          item_key: string
          kind: string
          user_id: string
        }
        Insert: {
          created_at?: string
          day: string
          item_key: string
          kind: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          item_key?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      districts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          station_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          station_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          station_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "districts_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_rsvps: {
        Row: {
          created_at: string
          event_id: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "org_events"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          id: string
          target_id: string
          target_type: string
        }
        Insert: {
          created_at?: string
          follower_id: string
          id?: string
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          id?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      group_invites: {
        Row: {
          created_at: string
          decided_at: string | null
          group_id: string
          id: string
          invitee_id: string
          inviter_id: string
          status: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          group_id: string
          id?: string
          invitee_id: string
          inviter_id: string
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          group_id?: string
          id?: string
          invitee_id?: string
          inviter_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          avatar_url: string | null
          cover_url: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          members_can_edit_art: boolean
          members_can_invite: boolean
          name: string
          privacy: Database["public"]["Enums"]["group_privacy"]
          slug: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          members_can_edit_art?: boolean
          members_can_invite?: boolean
          name: string
          privacy?: Database["public"]["Enums"]["group_privacy"]
          slug: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          members_can_edit_art?: boolean
          members_can_invite?: boolean
          name?: string
          privacy?: Database["public"]["Enums"]["group_privacy"]
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      hymn_collections: {
        Row: {
          code: string
          created_at: string
          id: string
          language: string
          language_name: string
          license_note: string | null
          name: string
          sort_order: number
          source_name: string | null
          source_url: string | null
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          language?: string
          language_name?: string
          license_note?: string | null
          name: string
          sort_order?: number
          source_name?: string | null
          source_url?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          language?: string
          language_name?: string
          license_note?: string | null
          name?: string
          sort_order?: number
          source_name?: string | null
          source_url?: string | null
        }
        Relationships: []
      }
      hymn_favorites: {
        Row: {
          created_at: string
          hymn_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          hymn_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          hymn_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hymn_favorites_hymn_id_fkey"
            columns: ["hymn_id"]
            isOneToOne: false
            referencedRelation: "hymns"
            referencedColumns: ["id"]
          },
        ]
      }
      hymn_recent: {
        Row: {
          hymn_id: string
          user_id: string
          viewed_at: string
        }
        Insert: {
          hymn_id: string
          user_id: string
          viewed_at?: string
        }
        Update: {
          hymn_id?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hymn_recent_hymn_id_fkey"
            columns: ["hymn_id"]
            isOneToOne: false
            referencedRelation: "hymns"
            referencedColumns: ["id"]
          },
        ]
      }
      hymns: {
        Row: {
          author: string | null
          collection_id: string
          created_at: string
          has_lyrics: boolean
          id: string
          lyrics: string
          number: number
          source_url: string | null
          theme: string | null
          title: string
          tune: string | null
        }
        Insert: {
          author?: string | null
          collection_id: string
          created_at?: string
          has_lyrics?: boolean
          id?: string
          lyrics: string
          number: number
          source_url?: string | null
          theme?: string | null
          title: string
          tune?: string | null
        }
        Update: {
          author?: string | null
          collection_id?: string
          created_at?: string
          has_lyrics?: boolean
          id?: string
          lyrics?: string
          number?: number
          source_url?: string | null
          theme?: string | null
          title?: string
          tune?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hymns_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "hymn_collections"
            referencedColumns: ["id"]
          },
        ]
      }
      join_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          message: string | null
          org_id: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          message?: string | null
          org_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          message?: string | null
          org_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "join_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      live_messages: {
        Row: {
          body: string
          created_at: string
          hidden: boolean
          id: string
          stream_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          hidden?: boolean
          id?: string
          stream_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          hidden?: boolean
          id?: string
          stream_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_messages_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "livestreams"
            referencedColumns: ["id"]
          },
        ]
      }
      live_reactions: {
        Row: {
          created_at: string
          id: string
          stream_id: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          stream_id: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          stream_id?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_reactions_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "livestreams"
            referencedColumns: ["id"]
          },
        ]
      }
      live_viewers: {
        Row: {
          joined_at: string
          last_seen: string
          stream_id: string
          user_id: string
        }
        Insert: {
          joined_at?: string
          last_seen?: string
          stream_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          last_seen?: string
          stream_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_viewers_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "livestreams"
            referencedColumns: ["id"]
          },
        ]
      }
      livestreams: {
        Row: {
          chat_enabled: boolean
          cover_url: string | null
          created_at: string
          description: string | null
          ended_at: string | null
          event_id: string | null
          host_id: string
          id: string
          org_id: string | null
          peak_viewers: number
          posted_as_org: boolean
          provider: string
          room_name: string
          room_url: string | null
          scheduled_at: string | null
          started_at: string | null
          status: string
          title: string
          updated_at: string
          visibility: string
        }
        Insert: {
          chat_enabled?: boolean
          cover_url?: string | null
          created_at?: string
          description?: string | null
          ended_at?: string | null
          event_id?: string | null
          host_id: string
          id?: string
          org_id?: string | null
          peak_viewers?: number
          posted_as_org?: boolean
          provider?: string
          room_name: string
          room_url?: string | null
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          chat_enabled?: boolean
          cover_url?: string | null
          created_at?: string
          description?: string | null
          ended_at?: string | null
          event_id?: string | null
          host_id?: string
          id?: string
          org_id?: string | null
          peak_viewers?: number
          posted_as_org?: boolean
          provider?: string
          room_name?: string
          room_url?: string | null
          scheduled_at?: string | null
          started_at?: string | null
          status?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "livestreams_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "org_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "livestreams_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_url: string | null
          body: string | null
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          attachment_url?: string | null
          body?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          attachment_url?: string | null
          body?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          new_status: string | null
          previous_status: string | null
          reason: string | null
          report_id: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          new_status?: string | null
          previous_status?: string | null
          reason?: string | null
          report_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          new_status?: string | null
          previous_status?: string | null
          reason?: string | null
          report_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      moderation_appeals: {
        Row: {
          action_id: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: string | null
          decision_note: string | null
          id: string
          message: string
          status: string
          user_id: string
        }
        Insert: {
          action_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          decision_note?: string | null
          id?: string
          message: string
          status?: string
          user_id?: string
        }
        Update: {
          action_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string | null
          decision_note?: string | null
          id?: string
          message?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_appeals_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "moderation_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      not_interested: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "not_interested_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          data: Json | null
          entity_id: string | null
          id: string
          kind: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          data?: Json | null
          entity_id?: string | null
          id?: string
          kind: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          data?: Json | null
          entity_id?: string | null
          id?: string
          kind?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      official_account_requests: {
        Row: {
          applicant_email: string
          applicant_name: string
          applicant_phone: string | null
          applicant_title: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          evidence_url: string | null
          id: string
          location: string | null
          notes: string | null
          org_id: string | null
          org_kind: Database["public"]["Enums"]["org_kind"]
          org_name: string
          parent_id: string | null
          requester_id: string
          review_note: string | null
          status: string
          updated_at: string
        }
        Insert: {
          applicant_email: string
          applicant_name: string
          applicant_phone?: string | null
          applicant_title: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          evidence_url?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          org_id?: string | null
          org_kind: Database["public"]["Enums"]["org_kind"]
          org_name: string
          parent_id?: string | null
          requester_id: string
          review_note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          applicant_email?: string
          applicant_name?: string
          applicant_phone?: string | null
          applicant_title?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          evidence_url?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          org_id?: string | null
          org_kind?: Database["public"]["Enums"]["org_kind"]
          org_name?: string
          parent_id?: string | null
          requester_id?: string
          review_note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "official_account_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "official_account_requests_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_events: {
        Row: {
          address: string | null
          banner_url: string | null
          capacity: number | null
          category: string
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          gallery: Json
          id: string
          is_online: boolean
          latitude: number | null
          livestream_url: string | null
          location: string | null
          longitude: number | null
          org_id: string | null
          posted_as_org: boolean
          price_cents: number
          resources: Json
          schedule: Json
          speakers: Json
          starts_at: string
          title: string
          visibility: string
        }
        Insert: {
          address?: string | null
          banner_url?: string | null
          capacity?: number | null
          category?: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          gallery?: Json
          id?: string
          is_online?: boolean
          latitude?: number | null
          livestream_url?: string | null
          location?: string | null
          longitude?: number | null
          org_id?: string | null
          posted_as_org?: boolean
          price_cents?: number
          resources?: Json
          schedule?: Json
          speakers?: Json
          starts_at: string
          title: string
          visibility?: string
        }
        Update: {
          address?: string | null
          banner_url?: string | null
          capacity?: number | null
          category?: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          gallery?: Json
          id?: string
          is_online?: boolean
          latitude?: number | null
          livestream_url?: string | null
          location?: string | null
          longitude?: number | null
          org_id?: string | null
          posted_as_org?: boolean
          price_cents?: number
          resources?: Json
          schedule?: Json
          speakers?: Json
          starts_at?: string
          title?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_requests: {
        Row: {
          conference_id: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          kind: string
          location: string | null
          name: string
          requester_id: string
          status: string
        }
        Insert: {
          conference_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind: string
          location?: string | null
          name: string
          requester_id?: string
          status?: string
        }
        Update: {
          conference_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind?: string
          location?: string | null
          name?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_requests_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          id: string
          joined_at: string
          org_id: string
          perms: string[]
          role: Database["public"]["Enums"]["org_role_enum"]
          title: string | null
          user_id: string
        }
        Insert: {
          id?: string
          joined_at?: string
          org_id: string
          perms?: string[]
          role?: Database["public"]["Enums"]["org_role_enum"]
          title?: string | null
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          org_id?: string
          perms?: string[]
          role?: Database["public"]["Enums"]["org_role_enum"]
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          id: string
          mpesa_till: string | null
          org_id: string
          plan_code: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          mpesa_till?: string | null
          org_id: string
          plan_code?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          mpesa_till?: string | null
          org_id?: string
          plan_code?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_subscriptions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_subscriptions_plan_code_fkey"
            columns: ["plan_code"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["code"]
          },
        ]
      }
      organizations: {
        Row: {
          avatar_url: string | null
          contact_email: string | null
          contact_phone: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          id: string
          is_official: boolean
          kind: Database["public"]["Enums"]["org_kind"]
          legacy_id: string | null
          legacy_table: string | null
          name: string
          official_status: string
          owner_id: string | null
          parent_id: string | null
          privacy: string
          slug: string
          updated_at: string
          verified_at: string | null
          verified_by: string | null
          website: string | null
        }
        Insert: {
          avatar_url?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_official?: boolean
          kind?: Database["public"]["Enums"]["org_kind"]
          legacy_id?: string | null
          legacy_table?: string | null
          name: string
          official_status?: string
          owner_id?: string | null
          parent_id?: string | null
          privacy?: string
          slug: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
          website?: string | null
        }
        Update: {
          avatar_url?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_official?: boolean
          kind?: Database["public"]["Enums"]["org_kind"]
          legacy_id?: string | null
          legacy_table?: string | null
          name?: string
          official_status?: string
          owner_id?: string | null
          parent_id?: string | null
          privacy?: string
          slug?: string
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          external_ref: string | null
          id: string
          org_id: string | null
          provider: string
          status: string
          user_id: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string
          currency?: string
          external_ref?: string | null
          id?: string
          org_id?: string | null
          provider?: string
          status?: string
          user_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          external_ref?: string | null
          id?: string
          org_id?: string | null
          provider?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["platform_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["platform_role"]
          user_id?: string
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          author_id: string
          content: string
          created_at: string
          id: string
          parent_id: string | null
          post_id: string
          removed_at: string | null
        }
        Insert: {
          author_id: string
          content: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id: string
          removed_at?: string | null
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id?: string
          removed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reactions: {
        Row: {
          created_at: string
          post_id: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reactions_type_fkey"
            columns: ["type"]
            isOneToOne: false
            referencedRelation: "reaction_types"
            referencedColumns: ["code"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          church_id: string | null
          comments_enabled: boolean
          content: string | null
          cover_url: string | null
          created_at: string
          department_id: string | null
          edited_at: string | null
          group_id: string | null
          id: string
          image_url: string | null
          is_announcement: boolean
          is_draft: boolean
          is_reel: boolean
          media: Json
          org_id: string | null
          posted_as_org: boolean
          reel_meta: Json
          removed_at: string | null
          scope: Database["public"]["Enums"]["post_scope"]
          updated_at: string
          video_url: string | null
          view_count: number
        }
        Insert: {
          author_id: string
          church_id?: string | null
          comments_enabled?: boolean
          content?: string | null
          cover_url?: string | null
          created_at?: string
          department_id?: string | null
          edited_at?: string | null
          group_id?: string | null
          id?: string
          image_url?: string | null
          is_announcement?: boolean
          is_draft?: boolean
          is_reel?: boolean
          media?: Json
          org_id?: string | null
          posted_as_org?: boolean
          reel_meta?: Json
          removed_at?: string | null
          scope?: Database["public"]["Enums"]["post_scope"]
          updated_at?: string
          video_url?: string | null
          view_count?: number
        }
        Update: {
          author_id?: string
          church_id?: string | null
          comments_enabled?: boolean
          content?: string | null
          cover_url?: string | null
          created_at?: string
          department_id?: string | null
          edited_at?: string | null
          group_id?: string | null
          id?: string
          image_url?: string | null
          is_announcement?: boolean
          is_draft?: boolean
          is_reel?: boolean
          media?: Json
          org_id?: string | null
          posted_as_org?: boolean
          reel_meta?: Json
          removed_at?: string | null
          scope?: Database["public"]["Enums"]["post_scope"]
          updated_at?: string
          video_url?: string | null
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "posts_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          country_code: string | null
          created_at: string
          display_name: string
          id: string
          onboarded: boolean
          phone_public: boolean
          updated_at: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          country_code?: string | null
          created_at?: string
          display_name: string
          id: string
          onboarded?: boolean
          phone_public?: boolean
          updated_at?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          country_code?: string | null
          created_at?: string
          display_name?: string
          id?: string
          onboarded?: boolean
          phone_public?: boolean
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      quiz_scores: {
        Row: {
          category: string
          created_at: string
          difficulty: string
          duration_seconds: number
          id: string
          mode: string
          score: number
          total: number
          user_id: string
        }
        Insert: {
          category?: string
          created_at?: string
          difficulty?: string
          duration_seconds?: number
          id?: string
          mode?: string
          score?: number
          total?: number
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          difficulty?: string
          duration_seconds?: number
          id?: string
          mode?: string
          score?: number
          total?: number
          user_id?: string
        }
        Relationships: []
      }
      reaction_types: {
        Row: {
          active: boolean
          code: string
          emoji: string
          label: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          code: string
          emoji: string
          label: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          code?: string
          emoji?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      reading_positions: {
        Row: {
          kind: string
          ref: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          kind: string
          ref?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          kind?: string
          ref?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reel_views: {
        Row: {
          post_id: string
          user_id: string
          viewed_at: string
        }
        Insert: {
          post_id: string
          user_id: string
          viewed_at?: string
        }
        Update: {
          post_id?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reel_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_posts: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_verses: {
        Row: {
          book_id: number
          book_name: string
          chapter: number
          created_at: string
          id: string
          note: string | null
          text: string
          translation: string
          updated_at: string
          user_id: string
          verse_end: number | null
          verse_start: number
        }
        Insert: {
          book_id: number
          book_name: string
          chapter: number
          created_at?: string
          id?: string
          note?: string | null
          text: string
          translation?: string
          updated_at?: string
          user_id: string
          verse_end?: number | null
          verse_start: number
        }
        Update: {
          book_id?: number
          book_name?: string
          chapter?: number
          created_at?: string
          id?: string
          note?: string | null
          text?: string
          translation?: string
          updated_at?: string
          user_id?: string
          verse_end?: number | null
          verse_start?: number
        }
        Relationships: []
      }
      stations: {
        Row: {
          conference_id: string
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        Insert: {
          conference_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "stations_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          audience: string
          audio_url: string | null
          author_id: string
          background: string | null
          caption: string | null
          created_at: string
          expires_at: string
          id: string
          media_items: Json
          media_kind: string
          media_url: string
          org_id: string | null
          removed_at: string | null
          source_post_id: string | null
        }
        Insert: {
          audience?: string
          audio_url?: string | null
          author_id: string
          background?: string | null
          caption?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          media_items?: Json
          media_kind?: string
          media_url: string
          org_id?: string | null
          removed_at?: string | null
          source_post_id?: string | null
        }
        Update: {
          audience?: string
          audio_url?: string | null
          author_id?: string
          background?: string | null
          caption?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          media_items?: Json
          media_kind?: string
          media_url?: string
          org_id?: string | null
          removed_at?: string | null
          source_post_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stories_source_post_id_fkey"
            columns: ["source_post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      story_views: {
        Row: {
          story_id: string
          viewed_at: string
          viewer_id: string
        }
        Insert: {
          story_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          story_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_views_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          code: string
          currency: string
          features: Json
          name: string
          price_cents: number
        }
        Insert: {
          code: string
          currency?: string
          features?: Json
          name: string
          price_cents?: number
        }
        Update: {
          code?: string
          currency?: string
          features?: Json
          name?: string
          price_cents?: number
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_departments: {
        Row: {
          created_at: string
          department_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          department_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          department_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_departments_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      user_memberships: {
        Row: {
          church_id: string | null
          conference_id: string | null
          created_at: string
          district_id: string | null
          station_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          church_id?: string | null
          conference_id?: string | null
          created_at?: string
          district_id?: string | null
          station_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          church_id?: string | null
          conference_id?: string | null
          created_at?: string
          district_id?: string | null
          station_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_memberships_church_id_fkey"
            columns: ["church_id"]
            isOneToOne: false
            referencedRelation: "churches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_memberships_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_memberships_district_id_fkey"
            columns: ["district_id"]
            isOneToOne: false
            referencedRelation: "districts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_memberships_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_moderation: {
        Row: {
          disabled_features: string[]
          force_logout_at: string | null
          reason: string | null
          status: string
          suspended_until: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
          warnings_count: number
        }
        Insert: {
          disabled_features?: string[]
          force_logout_at?: string | null
          reason?: string | null
          status?: string
          suspended_until?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
          warnings_count?: number
        }
        Update: {
          disabled_features?: string[]
          force_logout_at?: string | null
          reason?: string | null
          status?: string
          suspended_until?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          warnings_count?: number
        }
        Relationships: []
      }
      user_mutes: {
        Row: {
          created_at: string
          muted_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          muted_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          muted_id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_phones: {
        Row: {
          created_at: string
          phone_e164: string
          user_id: string
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          phone_e164: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          phone_e164?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      user_plus: {
        Row: {
          active_until: string | null
          created_at: string
          granted_by: string | null
          note: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          active_until?: string | null
          created_at?: string
          granted_by?: string | null
          note?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active_until?: string | null
          created_at?: string
          granted_by?: string | null
          note?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_group_invite: { Args: { _invite: string }; Returns: string }
      admin_can: { Args: { _area: string; _user: string }; Returns: boolean }
      admin_decide_appeal: {
        Args: { _appeal: string; _decision: string; _note?: string }
        Returns: undefined
      }
      admin_moderate_content: {
        Args: {
          _action: string
          _id: string
          _reason?: string
          _report?: string
          _type: string
        }
        Returns: undefined
      }
      admin_moderate_user: {
        Args: {
          _action: string
          _days?: number
          _features?: string[]
          _reason?: string
          _report?: string
          _user: string
        }
        Returns: undefined
      }
      admin_set_limit: {
        Args: { _key: string; _value: number }
        Returns: undefined
      }
      admin_set_plus: {
        Args: { _active: boolean; _until: string; _user: string }
        Returns: undefined
      }
      admin_stats: { Args: { _from: string; _to: string }; Returns: Json }
      admin_update_report: {
        Args: { _note?: string; _report: string; _status: string }
        Returns: undefined
      }
      approve_join_request: { Args: { _req: string }; Returns: undefined }
      can_manage_stream: {
        Args: { _stream: string; _user: string }
        Returns: boolean
      }
      can_view_stream: {
        Args: { _stream: string; _user: string }
        Returns: boolean
      }
      consume_usage: {
        Args: { _item_key: string; _kind: string }
        Returns: Json
      }
      create_group: {
        Args: {
          _description: string
          _name: string
          _privacy: string
          _slug: string
        }
        Returns: string
      }
      create_organization: {
        Args: {
          _description: string
          _kind: string
          _name: string
          _privacy: string
          _slug: string
        }
        Returns: string
      }
      decide_official_request: {
        Args: { _decision: string; _note?: string; _req: string }
        Returns: string
      }
      decide_org_request: {
        Args: { _approve: boolean; _req: string }
        Returns: string
      }
      decline_group_invite: { Args: { _invite: string }; Returns: undefined }
      email_for_identifier: { Args: { _identifier: string }; Returns: string }
      email_for_username: { Args: { _username: string }; Returns: string }
      ensure_group_conversation: { Args: { _group: string }; Returns: string }
      group_role: { Args: { _group: string; _user: string }; Returns: string }
      has_platform_role: {
        Args: {
          _role: Database["public"]["Enums"]["platform_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_conv_member: {
        Args: { _conv: string; _user: string }
        Returns: boolean
      }
      is_group_member: {
        Args: { _group: string; _user: string }
        Returns: boolean
      }
      is_platform_admin: { Args: { _user_id: string }; Returns: boolean }
      is_plus: { Args: { _user: string }; Returns: boolean }
      join_group: { Args: { _group: string }; Returns: undefined }
      log_admin_action: {
        Args: {
          _action: string
          _detail?: Json
          _entity_id: string
          _entity_type: string
        }
        Returns: undefined
      }
      open_group_chat: { Args: { _group: string }; Returns: string }
      org_user_role: {
        Args: { _org: string; _user: string }
        Returns: Database["public"]["Enums"]["org_role_enum"]
      }
      record_reel_view: { Args: { _post: string }; Returns: undefined }
      send_message: {
        Args: { _attachment_url?: string; _body: string; _conversation: string }
        Returns: string
      }
      set_group_role: {
        Args: { _group: string; _role: string; _user: string }
        Returns: undefined
      }
      start_dm: { Args: { _other: string }; Returns: string }
      submit_ranked_quiz: {
        Args: {
          _category: string
          _difficulty: string
          _duration: number
          _score: number
          _total: number
        }
        Returns: string
      }
      usage_day: { Args: never; Returns: string }
      usage_status: { Args: { _kind: string }; Returns: Json }
      user_can: { Args: { _feature: string; _user: string }; Returns: boolean }
      username_available: { Args: { _username: string }; Returns: boolean }
      users_with_active_story: { Args: { _ids: string[] }; Returns: string[] }
    }
    Enums: {
      group_privacy: "public" | "private"
      org_kind:
        | "church"
        | "department"
        | "district"
        | "conference"
        | "organization"
        | "general_conference"
        | "union_conference"
      org_role_enum: "admin" | "moderator" | "member"
      platform_role:
        | "super_admin"
        | "admin"
        | "moderator"
        | "moderation_admin"
        | "user_admin"
        | "content_admin"
        | "org_admin"
        | "event_admin"
        | "support_admin"
      post_scope: "public" | "church" | "department" | "group"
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
      group_privacy: ["public", "private"],
      org_kind: [
        "church",
        "department",
        "district",
        "conference",
        "organization",
        "general_conference",
        "union_conference",
      ],
      org_role_enum: ["admin", "moderator", "member"],
      platform_role: [
        "super_admin",
        "admin",
        "moderator",
        "moderation_admin",
        "user_admin",
        "content_admin",
        "org_admin",
        "event_admin",
        "support_admin",
      ],
      post_scope: ["public", "church", "department", "group"],
    },
  },
} as const
