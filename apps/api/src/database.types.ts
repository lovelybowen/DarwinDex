export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      admin_codes: {
        Row: {
          challenge_id: string;
          failures: number;
          grant_id: string;
          issued_at: string;
          proof: string | null;
          source_key: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id?: string;
          failures?: number;
          grant_id: string;
          issued_at: string;
          proof?: string | null;
          source_key: string;
        };
        Update: {
          challenge_id?: string;
          failures?: number;
          grant_id?: string;
          issued_at?: string;
          proof?: string | null;
          source_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_codes_grant_id_fkey";
            columns: ["grant_id"];
            isOneToOne: true;
            referencedRelation: "admin_grants";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_grants: {
        Row: {
          email: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          email: string;
          id?: string;
        };
        Update: {
          email?: string;
          id?: string;
        };
        Relationships: [];
      };
      admin_sessions: {
        Row: {
          active_at: string;
          grant_id: string;
          identity_id: string;
          started_at: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          active_at?: string;
          grant_id: string;
          identity_id: string;
          started_at?: string;
          token_hash: string;
        };
        Update: {
          active_at?: string;
          grant_id?: string;
          identity_id?: string;
          started_at?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_sessions_grant_id_fkey";
            columns: ["grant_id"];
            isOneToOne: false;
            referencedRelation: "admin_grants";
            referencedColumns: ["id"];
          },
        ];
      };
      budget_alerts: {
        Row: {
          budget_day: string;
          claimed_at: string | null;
          kind: string;
          recipient: string;
          sent_at: string | null;
          threshold: number;
        };
        ComputedFields: never;
        Insert: {
          budget_day: string;
          claimed_at?: string | null;
          kind: string;
          recipient: string;
          sent_at?: string | null;
          threshold: number;
        };
        Update: {
          budget_day?: string;
          claimed_at?: string | null;
          kind?: string;
          recipient?: string;
          sent_at?: string | null;
          threshold?: number;
        };
        Relationships: [];
      };
      budget_changes: {
        Row: {
          actor: string;
          id: number;
          kind: string;
          occurred_at: string;
          previous: NonNullable<Json>;
          requested: NonNullable<Json>;
          result: string;
          saved_revision: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor: string;
          id?: never;
          kind: string;
          occurred_at?: string;
          previous: NonNullable<Json>;
          requested: NonNullable<Json>;
          result: string;
          saved_revision?: string | null;
        };
        Update: {
          actor?: string;
          id?: never;
          kind?: string;
          occurred_at?: string;
          previous?: NonNullable<Json>;
          requested?: NonNullable<Json>;
          result?: string;
          saved_revision?: string | null;
        };
        Relationships: [];
      };
      card_discards: {
        Row: {
          card_id: string;
          cleaned_at: string | null;
          cleanup_at: string;
          discarded_at: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          cleaned_at?: string | null;
          cleanup_at?: string;
          discarded_at: string;
        };
        Update: {
          card_id?: string;
          cleaned_at?: string | null;
          cleanup_at?: string;
          discarded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "card_discards_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "card_discards_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "player_cards";
            referencedColumns: ["id"];
          },
        ];
      };
      card_operations: {
        Row: {
          action: string;
          card_id: string;
          confirmed_copies: number | null;
          player_id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          card_id: string;
          confirmed_copies?: number | null;
          player_id: string;
          request_id: string;
        };
        Update: {
          action?: string;
          card_id?: string;
          confirmed_copies?: number | null;
          player_id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "card_operations_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "card_operations_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "player_cards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "card_operations_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      cards: {
        Row: {
          artwork_key: string;
          id: string;
          issued_at: string;
          observation_id: string;
          output_version: string;
        };
        ComputedFields: never;
        Insert: {
          artwork_key: string;
          id?: string;
          issued_at?: string;
          observation_id: string;
          output_version: string;
        };
        Update: {
          artwork_key?: string;
          id?: string;
          issued_at?: string;
          observation_id?: string;
          output_version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cards_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "pending_tasks";
            referencedColumns: ["observation_id"];
          },
        ];
      };
      catalog_asset_revisions: {
        Row: {
          action: string;
          candidate: Json | null;
          created_at: string;
          distribution: Json | null;
          editor: string;
          selected: Json | null;
          species_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          candidate?: Json | null;
          created_at?: string;
          distribution?: Json | null;
          editor: string;
          selected?: Json | null;
          species_id: string;
          version: number;
        };
        Update: {
          action?: string;
          candidate?: Json | null;
          created_at?: string;
          distribution?: Json | null;
          editor?: string;
          selected?: Json | null;
          species_id?: string;
          version?: number;
        };
        Relationships: [];
      };
      catalog_availability_events: {
        Row: {
          action: string | null;
          administrator: string | null;
          base_version: number | null;
          finished_at: string;
          replay_key: string | null;
          request_id: string;
          result: string;
          revision: number;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          action?: string | null;
          administrator?: string | null;
          base_version?: number | null;
          finished_at?: string;
          replay_key?: string | null;
          request_id: string;
          result: string;
          revision: number;
          species_id: string;
        };
        Update: {
          action?: string | null;
          administrator?: string | null;
          base_version?: number | null;
          finished_at?: string;
          replay_key?: string | null;
          request_id?: string;
          result?: string;
          revision?: number;
          species_id?: string;
        };
        Relationships: [];
      };
      catalog_batch_rows: {
        Row: {
          batch: string;
          line: number;
          receipts: string[];
          species: Json | null;
          state: string;
        };
        ComputedFields: never;
        Insert: {
          batch: string;
          line: number;
          receipts?: string[];
          species?: Json | null;
          state?: string;
        };
        Update: {
          batch?: string;
          line?: number;
          receipts?: string[];
          species?: Json | null;
          state?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_batch_rows_batch_fkey";
            columns: ["batch"];
            isOneToOne: false;
            referencedRelation: "catalog_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_batches: {
        Row: {
          actions: NonNullable<Json>;
          editor: string;
          id: string;
          names: string[];
          number: number;
          submitted: string;
        };
        ComputedFields: never;
        Insert: {
          actions?: NonNullable<Json>;
          editor: string;
          id: string;
          names: string[];
          number?: never;
          submitted?: string;
        };
        Update: {
          actions?: NonNullable<Json>;
          editor?: string;
          id?: string;
          names?: string[];
          number?: never;
          submitted?: string;
        };
        Relationships: [];
      };
      catalog_calls: {
        Row: {
          actual_micros: number | null;
          attempt: number;
          budget_day: string;
          created_at: string;
          reserved_micros: number;
          status: string;
          task: string;
          work: string;
        };
        ComputedFields: never;
        Insert: {
          actual_micros?: number | null;
          attempt: number;
          budget_day?: string;
          created_at?: string;
          reserved_micros: number;
          status?: string;
          task: string;
          work: string;
        };
        Update: {
          actual_micros?: number | null;
          attempt?: number;
          budget_day?: string;
          created_at?: string;
          reserved_micros?: number;
          status?: string;
          task?: string;
          work?: string;
        };
        Relationships: [];
      };
      catalog_categories: {
        Row: {
          en: string;
          enabled: boolean;
          icon: string;
          id: string;
          position: number;
          version: number;
          zh: string;
        };
        ComputedFields: never;
        Insert: {
          en: string;
          enabled?: boolean;
          icon: string;
          id?: string;
          position: number;
          version?: number;
          zh: string;
        };
        Update: {
          en?: string;
          enabled?: boolean;
          icon?: string;
          id?: string;
          position?: number;
          version?: number;
          zh?: string;
        };
        Relationships: [];
      };
      catalog_drafts: {
        Row: {
          created_at: string;
          scientific_name: string;
          source: NonNullable<Json>;
          source_id: string;
          species_id: string;
          synonyms: string[];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          scientific_name: string;
          source: NonNullable<Json>;
          source_id?: never;
          species_id?: string;
          synonyms: string[];
        };
        Update: {
          created_at?: string;
          scientific_name?: string;
          source?: NonNullable<Json>;
          source_id?: never;
          species_id?: string;
          synonyms?: string[];
        };
        Relationships: [];
      };
      catalog_drawings: {
        Row: {
          created_at: string;
          editor: string;
          id: string;
          request_id: string;
          species_id: string;
          status: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          editor: string;
          id?: string;
          request_id: string;
          species_id: string;
          status?: string;
          version: number;
        };
        Update: {
          created_at?: string;
          editor?: string;
          id?: string;
          request_id?: string;
          species_id?: string;
          status?: string;
          version?: number;
        };
        Relationships: [];
      };
      catalog_generations: {
        Row: {
          attempt: number;
          editor: string;
          failed: string[];
          id: string;
          preset: NonNullable<Json>;
          request: NonNullable<Json>;
          request_id: string;
          scientific_name: string;
          source: NonNullable<Json>;
          species_id: string;
          started_at: string;
          status: string;
          suggestions: NonNullable<Json>;
          version: number;
          work: string;
        };
        ComputedFields: never;
        Insert: {
          attempt: number;
          editor: string;
          failed?: string[];
          id?: string;
          preset: NonNullable<Json>;
          request: NonNullable<Json>;
          request_id: string;
          scientific_name: string;
          source: NonNullable<Json>;
          species_id: string;
          started_at?: string;
          status: string;
          suggestions: NonNullable<Json>;
          version: number;
          work: string;
        };
        Update: {
          attempt?: number;
          editor?: string;
          failed?: string[];
          id?: string;
          preset?: NonNullable<Json>;
          request?: NonNullable<Json>;
          request_id?: string;
          scientific_name?: string;
          source?: NonNullable<Json>;
          species_id?: string;
          started_at?: string;
          status?: string;
          suggestions?: NonNullable<Json>;
          version?: number;
          work?: string;
        };
        Relationships: [];
      };
      catalog_policy: {
        Row: {
          daily_limit_micros: number;
          notify_email: string | null;
          revision: string;
          singleton: boolean;
          thresholds: number[];
        };
        ComputedFields: never;
        Insert: {
          daily_limit_micros?: number;
          notify_email?: string | null;
          revision?: string;
          singleton?: boolean;
          thresholds?: number[];
        };
        Update: {
          daily_limit_micros?: number;
          notify_email?: string | null;
          revision?: string;
          singleton?: boolean;
          thresholds?: number[];
        };
        Relationships: [];
      };
      catalog_releases: {
        Row: {
          base_version: number;
          blockers: NonNullable<Json>;
          created_at: string;
          finished_at: string | null;
          manifest: NonNullable<Json>;
          previous: NonNullable<Json>;
          publisher: string;
          request_id: string;
          selection: NonNullable<Json>;
          status: string;
          target_version: number | null;
        };
        ComputedFields: never;
        Insert: {
          base_version: number;
          blockers?: NonNullable<Json>;
          created_at?: string;
          finished_at?: string | null;
          manifest: NonNullable<Json>;
          previous: NonNullable<Json>;
          publisher: string;
          request_id?: string;
          selection: NonNullable<Json>;
          status: string;
          target_version?: number | null;
        };
        Update: {
          base_version?: number;
          blockers?: NonNullable<Json>;
          created_at?: string;
          finished_at?: string | null;
          manifest?: NonNullable<Json>;
          previous?: NonNullable<Json>;
          publisher?: string;
          request_id?: string;
          selection?: NonNullable<Json>;
          status?: string;
          target_version?: number | null;
        };
        Relationships: [];
      };
      catalog_reviews: {
        Row: {
          approved: boolean;
          decision: NonNullable<Json>;
          reviewed_at: string;
          reviewer: string;
          revision: number;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          approved: boolean;
          decision: NonNullable<Json>;
          reviewed_at?: string;
          reviewer: string;
          revision: number;
          species_id: string;
        };
        Update: {
          approved?: boolean;
          decision?: NonNullable<Json>;
          reviewed_at?: string;
          reviewer?: string;
          revision?: number;
          species_id?: string;
        };
        Relationships: [];
      };
      catalog_revisions: {
        Row: {
          content: NonNullable<Json>;
          editor: string;
          saved_at: string;
          species_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          content: NonNullable<Json>;
          editor: string;
          saved_at?: string;
          species_id: string;
          version: number;
        };
        Update: {
          content?: NonNullable<Json>;
          editor?: string;
          saved_at?: string;
          species_id?: string;
          version?: number;
        };
        Relationships: [];
      };
      category_changes: {
        Row: {
          category_id: string;
          editor: string;
          request_id: string | null;
          saved_at: string | null;
          settings: NonNullable<Json>;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          editor: string;
          request_id?: string | null;
          saved_at?: string | null;
          settings: NonNullable<Json>;
          version: number;
        };
        Update: {
          category_id?: string;
          editor?: string;
          request_id?: string | null;
          saved_at?: string | null;
          settings?: NonNullable<Json>;
          version?: number;
        };
        Relationships: [];
      };
      collection_events: {
        Row: {
          card_id: string;
          created_at: string;
          processed_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          created_at?: string;
          processed_at?: string | null;
        };
        Update: {
          card_id?: string;
          created_at?: string;
          processed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "collection_events_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "card_collections";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "collection_events_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "collection_ledger";
            referencedColumns: ["card_id"];
          },
        ];
      };
      collection_ledger: {
        Row: {
          card_id: string;
          collected_at: string;
          deleted_at: string | null;
          game_day: string;
          method: string;
          player_id: string | null;
          processed_at: string;
          read_at: string | null;
          receipt: NonNullable<Json>;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          collected_at: string;
          deleted_at?: string | null;
          game_day: string;
          method: string;
          player_id?: string | null;
          processed_at: string;
          read_at?: string | null;
          receipt: NonNullable<Json>;
          species_id: string;
        };
        Update: {
          card_id?: string;
          collected_at?: string;
          deleted_at?: string | null;
          game_day?: string;
          method?: string;
          player_id?: string | null;
          processed_at?: string;
          read_at?: string | null;
          receipt?: NonNullable<Json>;
          species_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "card_collections_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "card_collections_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "player_cards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "card_collections_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      dashboard_coverage: {
        Row: {
          first_day: string;
          singleton: boolean;
        };
        ComputedFields: never;
        Insert: {
          first_day: string;
          singleton?: boolean;
        };
        Update: {
          first_day?: string;
          singleton?: boolean;
        };
        Relationships: [];
      };
      dashboard_daily: {
        Row: {
          active: number;
          day: string;
          retired_first_cards: number;
          returned7: number;
        };
        ComputedFields: never;
        Insert: {
          active?: number;
          day: string;
          retired_first_cards?: number;
          returned7?: number;
        };
        Update: {
          active?: number;
          day?: string;
          retired_first_cards?: number;
          returned7?: number;
        };
        Relationships: [];
      };
      dashboard_times: {
        Row: {
          active: number;
          day: string;
          moment: string;
          retired_registrations: number;
        };
        ComputedFields: never;
        Insert: {
          active?: number;
          day: string;
          moment: string;
          retired_registrations?: number;
        };
        Update: {
          active?: number;
          day?: string;
          moment?: string;
          retired_registrations?: number;
        };
        Relationships: [];
      };
      deletion_challenges: {
        Row: {
          challenge_id: string;
          confirmation: string | null;
          failures: number;
          issued_at: string;
          player_id: string;
          proof: string | null;
          session_key: string;
          source_key: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id?: string;
          confirmation?: string | null;
          failures?: number;
          issued_at: string;
          player_id: string;
          proof?: string | null;
          session_key: string;
          source_key: string;
        };
        Update: {
          challenge_id?: string;
          confirmation?: string | null;
          failures?: number;
          issued_at?: string;
          player_id?: string;
          proof?: string | null;
          session_key?: string;
          source_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deletion_challenges_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: true;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      dex_entries: {
        Row: {
          card_count: number;
          cover_id: string;
          player_id: string;
          species_id: string;
          unread_count: number;
        };
        ComputedFields: never;
        Insert: {
          card_count: number;
          cover_id: string;
          player_id: string;
          species_id: string;
          unread_count: number;
        };
        Update: {
          card_count?: number;
          cover_id?: string;
          player_id?: string;
          species_id?: string;
          unread_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "dex_entries_cover_id_fkey";
            columns: ["cover_id"];
            isOneToOne: false;
            referencedRelation: "card_collections";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "dex_entries_cover_id_fkey";
            columns: ["cover_id"];
            isOneToOne: false;
            referencedRelation: "collection_ledger";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "dex_entries_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      discovery_locations: {
        Row: {
          latitude: number;
          longitude: number;
          observation_id: string;
        };
        ComputedFields: never;
        Insert: {
          latitude: number;
          longitude: number;
          observation_id: string;
        };
        Update: {
          latitude?: number;
          longitude?: number;
          observation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "discovery_locations_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discovery_locations_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "player_scans";
            referencedColumns: ["id"];
          },
        ];
      };
      eligible_guests: {
        Row: {
          owner_id: string;
        };
        ComputedFields: never;
        Insert: {
          owner_id: string;
        };
        Update: {
          owner_id?: string;
        };
        Relationships: [];
      };
      email_verification_locks: {
        Row: {
          expires_at: string;
          mailbox: string;
          owner: string;
        };
        ComputedFields: never;
        Insert: {
          expires_at: string;
          mailbox: string;
          owner: string;
        };
        Update: {
          expires_at?: string;
          mailbox?: string;
          owner?: string;
        };
        Relationships: [];
      };
      exploration_days: {
        Row: {
          game_day: string;
          player_id: string;
        };
        ComputedFields: never;
        Insert: {
          game_day: string;
          player_id: string;
        };
        Update: {
          game_day?: string;
          player_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exploration_days_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      feedback_attachments: {
        Row: {
          expires_at: string;
          id: string;
          player_id: string;
          ready: boolean;
          request_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          expires_at?: string;
          id?: string;
          player_id: string;
          ready?: boolean;
          request_id?: string | null;
        };
        Update: {
          expires_at?: string;
          id?: string;
          player_id?: string;
          ready?: boolean;
          request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "feedback_attachments_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feedback_attachments_player_id_request_id_fkey";
            columns: ["player_id", "request_id"];
            isOneToOne: false;
            referencedRelation: "player_feedback";
            referencedColumns: ["player_id", "request_id"];
          },
        ];
      };
      first_discoveries: {
        Row: {
          card_id: string;
          category_id: string | null;
          discovered_at: string;
          method: string;
          player_id: string;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          category_id?: string | null;
          discovered_at: string;
          method: string;
          player_id: string;
          species_id: string;
        };
        Update: {
          card_id?: string;
          category_id?: string | null;
          discovered_at?: string;
          method?: string;
          player_id?: string;
          species_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "first_discoveries_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "card_collections";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "first_discoveries_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "collection_ledger";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "first_discoveries_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      game_rules: {
        Row: {
          allowance: number;
          level_step: number;
          published_at: string;
          rewards: NonNullable<Json>;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          allowance: number;
          level_step: number;
          published_at?: string;
          rewards: NonNullable<Json>;
          version: string;
        };
        Update: {
          allowance?: number;
          level_step?: number;
          published_at?: string;
          rewards?: NonNullable<Json>;
          version?: string;
        };
        Relationships: [];
      };
      guest_intake: {
        Row: {
          closed_at: string | null;
          source_version: string;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          source_version: string;
        };
        Update: {
          closed_at?: string | null;
          source_version?: string;
        };
        Relationships: [];
      };
      observations: {
        Row: {
          id: string;
          owner_id: string;
          photo_key: string;
          received_at: string;
          source_version: string;
          status: string;
          submission_id: string;
          upload_bytes: number;
          upload_sha256: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          owner_id: string;
          photo_key: string;
          received_at?: string;
          source_version?: string;
          status?: string;
          submission_id: string;
          upload_bytes: number;
          upload_sha256: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          photo_key?: string;
          received_at?: string;
          source_version?: string;
          status?: string;
          submission_id?: string;
          upload_bytes?: number;
          upload_sha256?: string;
        };
        Relationships: [
          {
            foreignKeyName: "observations_source_version_fkey";
            columns: ["source_version"];
            isOneToOne: false;
            referencedRelation: "guest_intake";
            referencedColumns: ["source_version"];
          },
        ];
      };
      original_views: {
        Row: {
          administrator: string | null;
          id: string;
          observation_id: string;
          occurred_at: string;
          result: string;
        };
        ComputedFields: never;
        Insert: {
          administrator?: string | null;
          id?: string;
          observation_id: string;
          occurred_at?: string;
          result: string;
        };
        Update: {
          administrator?: string | null;
          id?: string;
          observation_id?: string;
          occurred_at?: string;
          result?: string;
        };
        Relationships: [];
      };
      pending_tasks: {
        Row: {
          dispatched_at: string | null;
          observation_id: string;
          species_id: string | null;
          stage: string;
        };
        ComputedFields: never;
        Insert: {
          dispatched_at?: string | null;
          observation_id: string;
          species_id?: string | null;
          stage?: string;
        };
        Update: {
          dispatched_at?: string | null;
          observation_id?: string;
          species_id?: string | null;
          stage?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pending_tasks_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "observations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pending_tasks_species_id_fkey";
            columns: ["species_id"];
            isOneToOne: false;
            referencedRelation: "species";
            referencedColumns: ["id"];
          },
        ];
      };
      player_access_events: {
        Row: {
          action: string;
          administrator: string | null;
          id: string;
          occurred_at: string;
          player_id: string | null;
          result: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          administrator?: string | null;
          id?: string;
          occurred_at?: string;
          player_id?: string | null;
          result: string;
        };
        Update: {
          action?: string;
          administrator?: string | null;
          id?: string;
          occurred_at?: string;
          player_id?: string | null;
          result?: string;
        };
        Relationships: [];
      };
      player_admissions: {
        Row: {
          email: string;
        };
        ComputedFields: never;
        Insert: {
          email: string;
        };
        Update: {
          email?: string;
        };
        Relationships: [];
      };
      player_avatars: {
        Row: {
          cleanup_at: string | null;
          id: string;
          official: string | null;
          player_id: string;
          source_card_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          cleanup_at?: string | null;
          id?: string;
          official?: string | null;
          player_id: string;
          source_card_id?: string | null;
        };
        Update: {
          cleanup_at?: string | null;
          id?: string;
          official?: string | null;
          player_id?: string;
          source_card_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "player_avatars_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "player_avatars_source_card_id_fkey";
            columns: ["source_card_id"];
            isOneToOne: false;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "player_avatars_source_card_id_fkey";
            columns: ["source_card_id"];
            isOneToOne: false;
            referencedRelation: "player_cards";
            referencedColumns: ["id"];
          },
        ];
      };
      player_cards: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          illustration_key: string;
          observation_id: string;
          rarity: string;
          release_id: string;
          retry_collection_at: string | null;
          reward_version: string;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at: string;
          expires_at: string;
          id?: string;
          illustration_key: string;
          observation_id: string;
          rarity: string;
          release_id: string;
          retry_collection_at?: string | null;
          reward_version: string;
          species_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          illustration_key?: string;
          observation_id?: string;
          rarity?: string;
          release_id?: string;
          retry_collection_at?: string | null;
          reward_version?: string;
          species_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "player_cards_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "player_cards_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "player_scans";
            referencedColumns: ["id"];
          },
        ];
      };
      player_codes: {
        Row: {
          challenge_id: string;
          failures: number;
          issued_at: string;
          mailbox: string;
          proof: string | null;
          source_key: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id?: string;
          failures?: number;
          issued_at: string;
          mailbox: string;
          proof?: string | null;
          source_key: string;
        };
        Update: {
          challenge_id?: string;
          failures?: number;
          issued_at?: string;
          mailbox?: string;
          proof?: string | null;
          source_key?: string;
        };
        Relationships: [];
      };
      player_deletions: {
        Row: {
          backup_due: string;
          cleaned_at: string | null;
          cleanup_due: string;
          player_id: string;
          requested_at: string;
          retain_admin_identity: boolean;
          scrubbed_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          backup_due: string;
          cleaned_at?: string | null;
          cleanup_due: string;
          player_id: string;
          requested_at: string;
          retain_admin_identity: boolean;
          scrubbed_at?: string | null;
        };
        Update: {
          backup_due?: string;
          cleaned_at?: string | null;
          cleanup_due?: string;
          player_id?: string;
          requested_at?: string;
          retain_admin_identity?: boolean;
          scrubbed_at?: string | null;
        };
        Relationships: [];
      };
      player_feedback: {
        Row: {
          attachments: string[];
          card_id: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          message: string;
          player_id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          attachments: string[];
          card_id?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          message: string;
          player_id: string;
          request_id: string;
        };
        Update: {
          attachments?: string[];
          card_id?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          message?: string;
          player_id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "player_feedback_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "player_feedback_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "player_cards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "player_feedback_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      player_growth: {
        Row: {
          latest_day: string | null;
          level: number;
          longest: number;
          player_id: string;
          progress: number;
          streak: number;
          total_xp: number;
        };
        ComputedFields: never;
        Insert: {
          latest_day?: string | null;
          level?: number;
          longest?: number;
          player_id: string;
          progress?: number;
          streak?: number;
          total_xp?: number;
        };
        Update: {
          latest_day?: string | null;
          level?: number;
          longest?: number;
          player_id?: string;
          progress?: number;
          streak?: number;
          total_xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "player_growth_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: true;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      player_registration: {
        Row: {
          enabled: boolean;
          singleton: boolean;
        };
        ComputedFields: never;
        Insert: {
          enabled: boolean;
          singleton?: boolean;
        };
        Update: {
          enabled?: boolean;
          singleton?: boolean;
        };
        Relationships: [];
      };
      player_scans: {
        Row: {
          allowance_kind: string;
          game_day: string;
          id: string;
          instance_id: string;
          photo_key: string;
          player_id: string | null;
          received_at: string;
          released_at: string | null;
          remaining: number;
          submission_id: string;
          upload_bytes: number | null;
          upload_sha256: string | null;
        };
        ComputedFields: never;
        Insert: {
          allowance_kind?: string;
          game_day: string;
          id?: string;
          instance_id: string;
          photo_key: string;
          player_id?: string | null;
          received_at: string;
          released_at?: string | null;
          remaining: number;
          submission_id: string;
          upload_bytes?: number | null;
          upload_sha256?: string | null;
        };
        Update: {
          allowance_kind?: string;
          game_day?: string;
          id?: string;
          instance_id?: string;
          photo_key?: string;
          player_id?: string | null;
          received_at?: string;
          released_at?: string | null;
          remaining?: number;
          submission_id?: string;
          upload_bytes?: number | null;
          upload_sha256?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "player_scans_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      player_sessions: {
        Row: {
          active_at: string;
          player_id: string;
          started_at: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          active_at?: string;
          player_id: string;
          started_at?: string;
          token_hash: string;
        };
        Update: {
          active_at?: string;
          player_id?: string;
          started_at?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "player_sessions_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      players: {
        Row: {
          access_version: string;
          avatar: string;
          deleted_at: string | null;
          disabled: boolean;
          id: string;
          identity_id: string;
          joined_at: string;
          last_login_at: string | null;
          last_visit_day: string | null;
          nickname: string;
          time_zone: string;
        };
        ComputedFields: never;
        Insert: {
          access_version?: string;
          avatar?: string;
          deleted_at?: string | null;
          disabled?: boolean;
          id?: string;
          identity_id: string;
          joined_at?: string;
          last_login_at?: string | null;
          last_visit_day?: string | null;
          nickname: string;
          time_zone: string;
        };
        Update: {
          access_version?: string;
          avatar?: string;
          deleted_at?: string | null;
          disabled?: boolean;
          id?: string;
          identity_id?: string;
          joined_at?: string;
          last_login_at?: string | null;
          last_visit_day?: string | null;
          nickname?: string;
          time_zone?: string;
        };
        Relationships: [];
      };
      private_cleanup: {
        Row: {
          asset_id: string | null;
          attempts: number;
          cleaned_at: string | null;
          due_at: string;
          id: string;
          kind: string;
          objects: string[];
          observation_id: string | null;
          player_id: string | null;
          retry_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          asset_id?: string | null;
          attempts?: number;
          cleaned_at?: string | null;
          due_at: string;
          id?: string;
          kind: string;
          objects: string[];
          observation_id?: string | null;
          player_id?: string | null;
          retry_at?: string | null;
        };
        Update: {
          asset_id?: string | null;
          attempts?: number;
          cleaned_at?: string | null;
          due_at?: string;
          id?: string;
          kind?: string;
          objects?: string[];
          observation_id?: string | null;
          player_id?: string | null;
          retry_at?: string | null;
        };
        Relationships: [];
      };
      published_scan_species: {
        Row: {
          card_profile: Json | null;
          category_id: string | null;
          collecting: boolean;
          dex_key: string;
          en: string;
          rarity: string | null;
          release_id: string;
          scientific_name: string;
          source_ids: string[];
          species_id: string;
          synonyms: string[];
          zh: string;
        };
        ComputedFields: never;
        Insert: {
          card_profile?: Json | null;
          category_id?: string | null;
          collecting: boolean;
          dex_key?: string;
          en: string;
          rarity?: string | null;
          release_id: string;
          scientific_name: string;
          source_ids: string[];
          species_id: string;
          synonyms?: string[];
          zh: string;
        };
        Update: {
          card_profile?: Json | null;
          category_id?: string | null;
          collecting?: boolean;
          dex_key?: string;
          en?: string;
          rarity?: string | null;
          release_id?: string;
          scientific_name?: string;
          source_ids?: string[];
          species_id?: string;
          synonyms?: string[];
          zh?: string;
        };
        Relationships: [];
      };
      retired_activity: {
        Row: {
          day: string;
          next_day: number;
          registrations: number;
          visits: number;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          next_day?: number;
          registrations?: number;
          visits?: number;
        };
        Update: {
          day?: string;
          next_day?: number;
          registrations?: number;
          visits?: number;
        };
        Relationships: [];
      };
      retired_species: {
        Row: {
          day: string;
          players: number;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          players: number;
          species_id: string;
        };
        Update: {
          day?: string;
          players?: number;
          species_id?: string;
        };
        Relationships: [];
      };
      save_requests: {
        Row: {
          card_id: string;
          original: boolean;
          player_id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          original: boolean;
          player_id: string;
          request_id: string;
        };
        Update: {
          card_id?: string;
          original?: boolean;
          player_id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "save_requests_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "card_collections";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "save_requests_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "collection_ledger";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "save_requests_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      scan_calls: {
        Row: {
          actual_micros: number | null;
          attempt: number;
          call_id: string;
          channel: string;
          config_version: string;
          created_at: string;
          model: string;
          next_fee_check: string;
          observation_id: string;
          provider_id: string | null;
          reported_at: string | null;
          sent_at: string | null;
          status: string;
          step: string;
          usage_units: Json | null;
        };
        ComputedFields: never;
        Insert: {
          actual_micros?: number | null;
          attempt: number;
          call_id: string;
          channel: string;
          config_version: string;
          created_at?: string;
          model: string;
          next_fee_check?: string;
          observation_id: string;
          provider_id?: string | null;
          reported_at?: string | null;
          sent_at?: string | null;
          status: string;
          step: string;
          usage_units?: Json | null;
        };
        Update: {
          actual_micros?: number | null;
          attempt?: number;
          call_id?: string;
          channel?: string;
          config_version?: string;
          created_at?: string;
          model?: string;
          next_fee_check?: string;
          observation_id?: string;
          provider_id?: string | null;
          reported_at?: string | null;
          sent_at?: string | null;
          status?: string;
          step?: string;
          usage_units?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "scan_calls_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: false;
            referencedRelation: "scan_tasks";
            referencedColumns: ["observation_id"];
          },
        ];
      };
      scan_catalog_history: {
        Row: {
          available: boolean;
          batch: string;
          category_id: string | null;
          effective_at: string;
          revision: number;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          available: boolean;
          batch?: string;
          category_id?: string | null;
          effective_at: string;
          revision?: never;
          species_id: string;
        };
        Update: {
          available?: boolean;
          batch?: string;
          category_id?: string | null;
          effective_at?: string;
          revision?: never;
          species_id?: string;
        };
        Relationships: [];
      };
      scan_credits: {
        Row: {
          game_day: string;
          player_id: string;
          quantity: number;
          source: string;
          source_id: string;
        };
        ComputedFields: never;
        Insert: {
          game_day: string;
          player_id: string;
          quantity: number;
          source: string;
          source_id: string;
        };
        Update: {
          game_day?: string;
          player_id?: string;
          quantity?: number;
          source?: string;
          source_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scan_credits_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      scan_grant_events: {
        Row: {
          administrator: string | null;
          after_balance: number | null;
          before_balance: number | null;
          id: string;
          occurred_at: string;
          player_id: string | null;
          preview_balance: number | null;
          quantity: number | null;
          reason: string | null;
          request_id: string | null;
          reset_at: string | null;
          result: string;
        };
        ComputedFields: never;
        Insert: {
          administrator?: string | null;
          after_balance?: number | null;
          before_balance?: number | null;
          id?: string;
          occurred_at?: string;
          player_id?: string | null;
          preview_balance?: number | null;
          quantity?: number | null;
          reason?: string | null;
          request_id?: string | null;
          reset_at?: string | null;
          result: string;
        };
        Update: {
          administrator?: string | null;
          after_balance?: number | null;
          before_balance?: number | null;
          id?: string;
          occurred_at?: string;
          player_id?: string | null;
          preview_balance?: number | null;
          quantity?: number | null;
          reason?: string | null;
          request_id?: string | null;
          reset_at?: string | null;
          result?: string;
        };
        Relationships: [];
      };
      scan_pauses: {
        Row: {
          paused_at: string;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          paused_at?: string;
          species_id: string;
        };
        Update: {
          paused_at?: string;
          species_id?: string;
        };
        Relationships: [];
      };
      scan_policy: {
        Row: {
          daily_limit_micros: number;
          enabled: boolean;
          notify_email: string | null;
          reserve_micros: number;
          revision: string;
          reward_version: string;
          singleton: boolean;
          thresholds: number[];
        };
        ComputedFields: never;
        Insert: {
          daily_limit_micros?: number;
          enabled?: boolean;
          notify_email?: string | null;
          reserve_micros?: number;
          revision?: string;
          reward_version?: string;
          singleton?: boolean;
          thresholds?: number[];
        };
        Update: {
          daily_limit_micros?: number;
          enabled?: boolean;
          notify_email?: string | null;
          reserve_micros?: number;
          revision?: string;
          reward_version?: string;
          singleton?: boolean;
          thresholds?: number[];
        };
        Relationships: [
          {
            foreignKeyName: "scan_policy_reward_version_fkey";
            columns: ["reward_version"];
            isOneToOne: false;
            referencedRelation: "game_rules";
            referencedColumns: ["version"];
          },
        ];
      };
      scan_reservations: {
        Row: {
          budget_day: string;
          micros: number;
          observation_id: string;
          original_micros: number | null;
          reconciled_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          budget_day: string;
          micros: number;
          observation_id: string;
          original_micros?: number | null;
          reconciled_at?: string | null;
        };
        Update: {
          budget_day?: string;
          micros?: number;
          observation_id?: string;
          original_micros?: number | null;
          reconciled_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "scan_reservations_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scan_reservations_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "player_scans";
            referencedColumns: ["id"];
          },
        ];
      };
      scan_tasks: {
        Row: {
          alerted_at: string | null;
          cleanup_queued_at: string | null;
          drawing: string | null;
          drawing_model: string;
          drawing_price: string;
          drawing_prompt: string;
          identification: Json | null;
          next_attempt_at: string;
          observation_id: string;
          recovery_at: string;
          release_id: string | null;
          result_reason: string | null;
          result_species: Json | null;
          settled_at: string | null;
          settlement: string | null;
          species_id: string | null;
          stage: string;
          workflow_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          alerted_at?: string | null;
          cleanup_queued_at?: string | null;
          drawing?: string | null;
          drawing_model?: string;
          drawing_price?: string;
          drawing_prompt?: string;
          identification?: Json | null;
          next_attempt_at?: string;
          observation_id: string;
          recovery_at?: string;
          release_id?: string | null;
          result_reason?: string | null;
          result_species?: Json | null;
          settled_at?: string | null;
          settlement?: string | null;
          species_id?: string | null;
          stage?: string;
          workflow_id?: string | null;
        };
        Update: {
          alerted_at?: string | null;
          cleanup_queued_at?: string | null;
          drawing?: string | null;
          drawing_model?: string;
          drawing_price?: string;
          drawing_prompt?: string;
          identification?: Json | null;
          next_attempt_at?: string;
          observation_id?: string;
          recovery_at?: string;
          release_id?: string | null;
          result_reason?: string | null;
          result_species?: Json | null;
          settled_at?: string | null;
          settlement?: string | null;
          species_id?: string | null;
          stage?: string;
          workflow_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "scan_tasks_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scan_tasks_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "player_scans";
            referencedColumns: ["id"];
          },
        ];
      };
      species: {
        Row: {
          collecting: boolean;
          en: string;
          id: string;
          scientific_name: string;
          trait_en: string;
          trait_zh: string;
          zh: string;
        };
        ComputedFields: never;
        Insert: {
          collecting?: boolean;
          en: string;
          id: string;
          scientific_name: string;
          trait_en: string;
          trait_zh: string;
          zh: string;
        };
        Update: {
          collecting?: boolean;
          en?: string;
          id?: string;
          scientific_name?: string;
          trait_en?: string;
          trait_zh?: string;
          zh?: string;
        };
        Relationships: [];
      };
      xp_events: {
        Row: {
          card_id: string;
          game_day: string;
          player_id: string;
          source: string;
          species_id: string;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          card_id: string;
          game_day: string;
          player_id: string;
          source: string;
          species_id: string;
          xp: number;
        };
        Update: {
          card_id?: string;
          game_day?: string;
          player_id?: string;
          source?: string;
          species_id?: string;
          xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "xp_events_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "card_collections";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "xp_events_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: false;
            referencedRelation: "collection_ledger";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "xp_events_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      admin_scan_records: {
        Row: {
          allowance_kind: string;
          balance: string | null;
          budget_day: string | null;
          card_id: string | null;
          cleaned_at: string | null;
          credit_day: string | null;
          deleted_at: string | null;
          discarded_at: string | null;
          game_day: string;
          id: string;
          initial_micros: number | null;
          labels: Json | null;
          nickname: string;
          outcome: string | null;
          paid: number | null;
          player_id: string | null;
          readable: boolean | null;
          ready_at: string | null;
          received_at: string;
          reconciled_at: string | null;
          reserved: number | null;
          result_reason: string | null;
          reviewing: number | null;
          saved_at: string | null;
          scientific_name: string | null;
          settled_at: string | null;
          species_id: string | null;
          stage: string;
          time_zone: string;
          unknown: number | null;
          scan_summary: Json | null;
        };
        ComputedFields: "scan_summary";
        Relationships: [
          {
            foreignKeyName: "player_scans_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      budget_policies: {
        Row: {
          daily_limit_micros: number | null;
          kind: string | null;
          notify_email: string | null;
          reserve_micros: number | null;
          revision: string | null;
          thresholds: number[] | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      card_collections: {
        Row: {
          card_id: string;
          collected_at: string;
          game_day: string;
          method: string;
          player_id: string | null;
          processed_at: string;
          read_at: string | null;
          receipt: NonNullable<Json>;
          species_id: string;
        };
        ComputedFields: never;
        Insert: {
          card_id?: string | null;
          collected_at?: string | null;
          game_day?: string | null;
          method?: string | null;
          player_id?: string | null;
          processed_at?: string | null;
          read_at?: string | null;
          receipt?: Json | null;
          species_id?: string | null;
        };
        Update: {
          card_id?: string | null;
          collected_at?: string | null;
          game_day?: string | null;
          method?: string | null;
          player_id?: string | null;
          processed_at?: string | null;
          read_at?: string | null;
          receipt?: Json | null;
          species_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "card_collections_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["card_id"];
          },
          {
            foreignKeyName: "card_collections_card_id_fkey";
            columns: ["card_id"];
            isOneToOne: true;
            referencedRelation: "player_cards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "card_collections_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
        ];
      };
      scan_call_costs: {
        Row: {
          actual_micros: number | null;
          attempt: number;
          billing: string | null;
          model: string;
          observation_id: string;
          reported_at: string | null;
          sent_at: string | null;
          status: string;
          step: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "scan_calls_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: false;
            referencedRelation: "scan_tasks";
            referencedColumns: ["observation_id"];
          },
        ];
      };
      scan_costs: {
        Row: {
          budget_day: string;
          initial_micros: number | null;
          observation_id: string;
          paid: number | null;
          reconciled_at: string | null;
          reserved: number | null;
          reviewing: number | null;
          unknown: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "scan_reservations_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "admin_scan_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scan_reservations_observation_id_fkey";
            columns: ["observation_id"];
            isOneToOne: true;
            referencedRelation: "player_scans";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      admin_activity: {
        Args: { filters: Json; session_hash: string };
        Returns: Json;
      };
      admin_budgets: {
        Args: { change?: Json; lookup?: string; session_hash: string };
        Returns: Json;
      };
      admin_card_scan: {
        Args: { session_hash: string; target: string };
        Returns: string;
      };
      admin_dashboard: {
        Args: { days: number; session_hash: string };
        Returns: Json;
      };
      admin_dashboard_growth: {
        Args: { days: number; session_hash: string };
        Returns: Json;
      };
      admin_feedback: {
        Args: {
          end_at: string;
          page_number: number;
          search_text: string;
          session_hash: string;
          start_at: string;
        };
        Returns: Json;
      };
      admin_player: {
        Args: {
          before_id: string;
          before_time: string;
          owner_id: string;
          session_hash: string;
        };
        Returns: Json;
      };
      admin_player_access: {
        Args: {
          disable_account: boolean;
          expected_version: string;
          operator_email: string;
          owner_id: string;
          session_hash: string;
        };
        Returns: Json;
      };
      admin_player_dex: {
        Args: {
          before_id: string;
          before_time: string;
          owner_id: string;
          session_hash: string;
          species_filter: string;
        };
        Returns: Json;
      };
      admin_players: {
        Args: {
          access_filter: string;
          before_id: string;
          before_time: string;
          joined_days: number;
          search_text: string;
          session_hash: string;
        };
        Returns: Json;
      };
      admin_scan: {
        Args: { session_hash: string; target: string };
        Returns: Json;
      };
      admin_scan_asset: {
        Args: {
          original: boolean;
          phase: string;
          request_id: string;
          session_hash: string;
          target: string;
        };
        Returns: string;
      };
      admin_scan_grant: {
        Args: {
          command?: Json;
          operation: string;
          owner_id: string;
          session_hash: string;
        };
        Returns: Json;
      };
      admin_scans: {
        Args: {
          before_id: string;
          before_time: string;
          day_filter: string;
          outcome_filter: string;
          search_text: string;
          session_hash: string;
          species_filter: string;
        };
        Returns: Json;
      };
      admin_settings: {
        Args: { change?: Json; lookup?: string; session_hash: string };
        Returns: Json;
      };
      advance_catalog_batch: {
        Args: {
          position_in_batch: number;
          proposal?: Json;
          retry?: Json;
          session_hash: string;
          settings: Json;
          target: string;
        };
        Returns: Json;
      };
      advance_illustration: {
        Args: { action: string; asset_key?: string; task: string };
        Returns: Json;
      };
      apply_collection: {
        Args: {
          decision: string;
          item: Omit<
            Database["public"]["Tables"]["player_cards"]["Row"],
            Database["public"]["Tables"]["player_cards"]["ComputedFields"]
          >;
          owner_id: string;
          zone: string;
        };
        Returns: undefined;
      };
      availability_replay_key: {
        Args: {
          actor: string;
          base: number;
          operation: string;
          request: string;
        };
        Returns: string;
      };
      browse_dex: { Args: { filters: Json; owner_id: string }; Returns: Json };
      card_decision: {
        Args: {
          browser_id: string;
          operation: string;
          owner_id: string;
          save: boolean;
          session_hash: string;
          target: string;
        };
        Returns: Json;
      };
      catalog_assets: {
        Args: { changes?: Json; session_hash: string; target: string };
        Returns: Json;
      };
      catalog_identity: {
        Args: {
          draft?: Json;
          query: string;
          save?: boolean;
          session_hash: string;
        };
        Returns: Json;
      };
      catalog_key: { Args: { value: string }; Returns: string };
      catalog_review: {
        Args: {
          record_review?: boolean;
          session_hash: string;
          submission?: Json;
          target: string;
        };
        Returns: Json;
      };
      catalog_suggestions: {
        Args: {
          checked_source?: Json;
          command?: Json;
          session_hash: string;
          settings?: Json;
          target: string;
        };
        Returns: Json;
      };
      change_availability: {
        Args: { action_name: string; input: Json; session_hash: string };
        Returns: Json;
      };
      claim_budget_alerts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          budget_day: string;
          claimed_at: string | null;
          kind: string;
          recipient: string;
          sent_at: string | null;
          threshold: number;
        }[];
        SetofOptions: {
          from: "*";
          to: "budget_alerts";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_discard_cleanup: {
        Args: { target?: string };
        Returns: {
          art: string;
          card: string;
          final_pass: boolean;
          incoming: string;
          observation: string;
          photo: string;
        }[];
      };
      claim_email_verification: {
        Args: { address_key: string; challenge: string };
        Returns: boolean;
      };
      claim_identification: { Args: { task: string }; Returns: string };
      claim_private_cleanup: {
        Args: { cutoff: string };
        Returns: {
          asset_id: string | null;
          attempts: number;
          cleaned_at: string | null;
          due_at: string;
          id: string;
          kind: string;
          objects: string[];
          observation_id: string | null;
          player_id: string | null;
          retry_at: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "private_cleanup";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      collect_due: { Args: { owner_id?: string }; Returns: Json };
      collect_player_cards: {
        Args: { owner_id: string; target: string };
        Returns: undefined;
      };
      current_game_settings: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      daily_budget: {
        Args: { category: string; day_key: string };
        Returns: Json;
      };
      dashboard_growth: {
        Args: { cutoff: string; days: number };
        Returns: Json;
      };
      dashboard_report: {
        Args: { cutoff: string; days: number };
        Returns: Json;
      };
      decide_player_deletion: {
        Args: {
          owner_id: string;
          remove_account: boolean;
          session_hash: string;
          ticket: string;
        };
        Returns: string;
      };
      delete_collected_card: {
        Args: {
          expected_copies: number;
          operation: string;
          owner_id: string;
          session_hash: string;
          target: string;
        };
        Returns: Json;
      };
      dex_card: {
        Args: { owner_id: string; slot: string; target?: string };
        Returns: Json;
      };
      dex_page: {
        Args: { after_key?: string; owner_id: string; section?: string };
        Returns: Json;
      };
      draft_rarity: {
        Args: { proposal: Json; session_hash: string; target: string };
        Returns: Json;
      };
      due_scan_fees: {
        Args: Record<PropertyKey, never>;
        Returns: {
          ref: string;
          task: string;
        }[];
      };
      due_scan_tasks: {
        Args: Record<PropertyKey, never>;
        Returns: {
          task: string;
          workflow: string;
        }[];
      };
      edit_catalog_draft: {
        Args: { changes?: Json; session_hash: string; target: string };
        Returns: Json;
      };
      edit_categories: {
        Args: { session_hash: string; settings?: Json; target?: string };
        Returns: Json;
      };
      feedback_image_owner: {
        Args: { asset_id: string; feedback_id: string; session_hash: string };
        Returns: string;
      };
      finish_catalog_drawing: {
        Args: { charge?: number; files?: Json; task_id: string };
        Returns: undefined;
      };
      finish_catalog_generation: {
        Args: { charge?: number; modules?: Json; task_id: string };
        Returns: undefined;
      };
      finish_private_cleanup: {
        Args: { completed: string[]; finished?: string };
        Returns: undefined;
      };
      growth_summary: {
        Args: { decision: string; owner_id: string };
        Returns: Json;
      };
      issue_card: {
        Args: { artwork: string; task: string; version: string };
        Returns: undefined;
      };
      login_admin: {
        Args: {
          authorized_id: string;
          mailbox: string;
          session_hash: string;
          verified_id: string;
        };
        Returns: Json;
      };
      login_player: {
        Args: {
          initial_name: string;
          mailbox: string;
          session_hash: string;
          verified_id: string;
          zone: string;
        };
        Returns: Json;
      };
      mark_card_read: {
        Args: { owner_id: string; target: string };
        Returns: Json;
      };
      next_collection_check: { Args: { owner_id: string }; Returns: string };
      open_player_session: { Args: { session_hash: string }; Returns: Json };
      peek_player_session: { Args: { session_hash: string }; Returns: Json };
      pending_decision: {
        Args: {
          action: string;
          browser_id: string;
          operation: string;
          owner_id: string;
          session_hash: string;
          target: string;
        };
        Returns: Json;
      };
      player_profile: {
        Args: { after_card?: string; owner_id: string; section?: string };
        Returns: Json;
      };
      prepare_asset_cleanup: { Args: { cutoff?: string }; Returns: string };
      prepare_private_cleanup: { Args: { cutoff?: string }; Returns: string };
      prepare_scan_call: {
        Args: { phase: string; task: string };
        Returns: Json;
      };
      queue_budget_alerts: {
        Args: { category: string; day_key: string };
        Returns: undefined;
      };
      rarity_suggestions: { Args: { session_hash: string }; Returns: Json };
      read_admin_session: {
        Args: { session_hash: string; touch: boolean };
        Returns: Json;
      };
      read_catalog_batches: {
        Args: { entries?: string[]; session_hash: string; target?: string };
        Returns: Json;
      };
      read_player_session: { Args: { session_hash: string }; Returns: Json };
      rebuild_dex: { Args: { owner_id: string }; Returns: undefined };
      receive_located_scan: {
        Args: {
          asset_key: string;
          browser_id: string;
          digest: string;
          lat: number;
          lon: number;
          owner_id: string;
          session_hash: string;
          size_bytes: number;
          submission: string;
        };
        Returns: Json;
      };
      receive_observation: {
        Args: {
          digest: string;
          guest: string;
          size_bytes: number;
          submission: string;
        };
        Returns: {
          id: string;
          owner_id: string;
          photo_key: string;
          received_at: string;
          source_version: string;
          status: string;
          submission_id: string;
          upload_bytes: number;
          upload_sha256: string;
        };
        SetofOptions: {
          from: "*";
          to: "observations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      receive_scan: {
        Args: {
          asset_key: string;
          browser_id: string;
          digest: string;
          owner_id: string;
          session_hash: string;
          size_bytes: number;
          submission: string;
        };
        Returns: Json;
      };
      reconcile_scan_budget: { Args: { task: string }; Returns: undefined };
      record_identification: {
        Args: { candidate: Json; task: string };
        Returns: undefined;
      };
      record_scan_invoice: {
        Args: {
          amount: number;
          provider: string;
          ref: string;
          task: string;
          units: Json;
        };
        Returns: undefined;
      };
      redeem_admin_code: {
        Args: {
          answer: string;
          at_time: string;
          mailbox: string;
          requested_id: string;
        };
        Returns: string;
      };
      redeem_player_code: {
        Args: {
          address_key: string;
          answer: string;
          at_time: string;
          requested_id: string;
        };
        Returns: string;
      };
      release_catalog: {
        Args: {
          checks?: Json;
          input?: Json;
          operation: string;
          session_hash: string;
        };
        Returns: Json;
      };
      report_catalog_cost: {
        Args: { charge?: number; job: string; number: number; step: string };
        Returns: boolean;
      };
      report_scan_call: {
        Args: { candidate?: Json; outcome: string; ref: string; task: string };
        Returns: number;
      };
      request_deletion_code: {
        Args: {
          answer: string;
          origin_key: string;
          owner_id: string;
          session_hash: string;
        };
        Returns: string;
      };
      reserve_admin_code: {
        Args: { at_time: string; mailbox: string; origin_key: string };
        Returns: string;
      };
      reserve_catalog_call: {
        Args: { amount: number; job: string; number: number; step: string };
        Returns: boolean;
      };
      reserve_player_code: {
        Args: { address_key: string; at_time: string; origin_key: string };
        Returns: string;
      };
      retire_feedback: {
        Args: { cutoff: string; owner_id: string };
        Returns: undefined;
      };
      review_drawing: { Args: { task: string }; Returns: boolean };
      review_scan_failure: {
        Args: { checked: boolean; task: string };
        Returns: string;
      };
      scan_availability: {
        Args: { decision: string; owner_id: string; zone: string };
        Returns: Json;
      };
      scan_interrupted: {
        Args: { species: string; task: string };
        Returns: boolean;
      };
      scan_summary: {
        Args: {
          item: Omit<
            Database["public"]["Views"]["admin_scan_records"]["Row"],
            Database["public"]["Views"]["admin_scan_records"]["ComputedFields"]
          >;
        };
        Returns: Json;
      };
      scanner_state: {
        Args: {
          browser_id: string;
          decision: string;
          owner_id: string;
          zone: string;
        };
        Returns: Json;
      };
      scrub_deleted_player: {
        Args: { cutoff: string; owner_id: string };
        Returns: undefined;
      };
      send_scan_call: { Args: { ref: string; task: string }; Returns: boolean };
      set_player_profile: {
        Args: {
          display_name?: string;
          image_id?: string;
          official_name?: string;
          owner_id: string;
          session_hash: string;
        };
        Returns: Json;
      };
      species_library: { Args: { session_hash: string }; Returns: Json };
      stage_private_upload: {
        Args: { incoming: boolean; object_key: string; owner_id: string };
        Returns: boolean;
      };
      submit_feedback: {
        Args: {
          content: string;
          images: string[];
          operation: string;
          owner_id: string;
          session_hash: string;
          target?: string;
        };
        Returns: string;
      };
      valid_card_profile: { Args: { profile: Json }; Returns: boolean };
      verify_deletion_code: {
        Args: {
          answer: string;
          challenge: string;
          owner_id: string;
          session_hash: string;
          ticket: string;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
