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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      antenatal_records: {
        Row: {
          created_at: string
          expected_delivery_date: string | null
          gravida: number | null
          id: string
          last_menstrual_period: string | null
          notes: string | null
          para: number | null
          patient_id: string
          registered_by: string | null
          risk_flags: string[]
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expected_delivery_date?: string | null
          gravida?: number | null
          id?: string
          last_menstrual_period?: string | null
          notes?: string | null
          para?: number | null
          patient_id: string
          registered_by?: string | null
          risk_flags?: string[]
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          expected_delivery_date?: string | null
          gravida?: number | null
          id?: string
          last_menstrual_period?: string | null
          notes?: string | null
          para?: number | null
          patient_id?: string
          registered_by?: string | null
          risk_flags?: string[]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "antenatal_records_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "antenatal_records_registered_by_fkey"
            columns: ["registered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      antenatal_visits: {
        Row: {
          antenatal_record_id: string
          created_at: string
          diastolic_bp: number | null
          fetal_heart_rate: number | null
          fundal_height_cm: number | null
          gestational_age_weeks: number | null
          id: string
          next_visit_date: string | null
          observations: string | null
          patient_id: string
          recorded_by: string | null
          risk_flags: string[]
          systolic_bp: number | null
          visit_date: string
          visit_id: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          antenatal_record_id: string
          created_at?: string
          diastolic_bp?: number | null
          fetal_heart_rate?: number | null
          fundal_height_cm?: number | null
          gestational_age_weeks?: number | null
          id?: string
          next_visit_date?: string | null
          observations?: string | null
          patient_id: string
          recorded_by?: string | null
          risk_flags?: string[]
          systolic_bp?: number | null
          visit_date?: string
          visit_id?: string | null
          weight_kg?: number | null
        }
        Update: {
          antenatal_record_id?: string
          created_at?: string
          diastolic_bp?: number | null
          fetal_heart_rate?: number | null
          fundal_height_cm?: number | null
          gestational_age_weeks?: number | null
          id?: string
          next_visit_date?: string | null
          observations?: string | null
          patient_id?: string
          recorded_by?: string | null
          risk_flags?: string[]
          systolic_bp?: number | null
          visit_date?: string
          visit_id?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "antenatal_visits_antenatal_record_id_fkey"
            columns: ["antenatal_record_id"]
            isOneToOne: false
            referencedRelation: "antenatal_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "antenatal_visits_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "antenatal_visits_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "antenatal_visits_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          created_at: string
          created_by: string | null
          department: string
          doctor_id: string | null
          duration_minutes: number
          id: string
          notes: string | null
          patient_id: string
          reason: string | null
          scheduled_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          department?: string
          doctor_id?: string | null
          duration_minutes?: number
          id?: string
          notes?: string | null
          patient_id: string
          reason?: string | null
          scheduled_at: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          department?: string
          doctor_id?: string | null
          duration_minutes?: number
          id?: string
          notes?: string | null
          patient_id?: string
          reason?: string | null
          scheduled_at?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      consultations: {
        Row: {
          chief_complaint: string | null
          created_at: string
          doctor_id: string | null
          doctor_notes: string | null
          examination_findings: string | null
          history_of_present_illness: string | null
          id: string
          medical_history: string | null
          patient_id: string
          status: string
          symptoms: string | null
          updated_at: string
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          chief_complaint?: string | null
          created_at?: string
          doctor_id?: string | null
          doctor_notes?: string | null
          examination_findings?: string | null
          history_of_present_illness?: string | null
          id?: string
          medical_history?: string | null
          patient_id: string
          status?: string
          symptoms?: string | null
          updated_at?: string
          visit_id: string
        }
        Update: {
          chief_complaint?: string | null
          created_at?: string
          doctor_id?: string | null
          doctor_notes?: string | null
          examination_findings?: string | null
          history_of_present_illness?: string | null
          id?: string
          medical_history?: string | null
          patient_id?: string
          status?: string
          symptoms?: string | null
          updated_at?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultations_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultations_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultations_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnoses: {
        Row: {
          consultation_id: string
          created_at: string
          description: string
          diagnosed_by: string | null
          diagnosis_type: string
          icd10_code: string
          id: string
          patient_id: string
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          created_at?: string
          description: string
          diagnosed_by?: string | null
          diagnosis_type?: string
          icd10_code: string
          id?: string
          patient_id: string
        }
        Update: {
          consultation_id?: string
          created_at?: string
          description?: string
          diagnosed_by?: string | null
          diagnosis_type?: string
          icd10_code?: string
          id?: string
          patient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnoses_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnoses_diagnosed_by_fkey"
            columns: ["diagnosed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnoses_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      emergency_contacts: {
        Row: {
          address: string | null
          created_at: string
          full_name: string
          id: string
          is_primary: boolean
          patient_id: string
          phone: string
          relationship: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          full_name: string
          id?: string
          is_primary?: boolean
          patient_id: string
          phone: string
          relationship?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          full_name?: string
          id?: string
          is_primary?: boolean
          patient_id?: string
          phone?: string
          relationship?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "emergency_contacts_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_batches: {
        Row: {
          batch_number: string
          cost_price: number | null
          expiry_date: string
          id: string
          medicine_id: string
          quantity_on_hand: number
          received_at: string
          received_by: string | null
          supplier: string | null
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          cost_price?: number | null
          expiry_date: string
          id?: string
          medicine_id: string
          quantity_on_hand?: number
          received_at?: string
          received_by?: string | null
          supplier?: string | null
        }
        Update: {
          batch_number?: string
          cost_price?: number | null
          expiry_date?: string
          id?: string
          medicine_id?: string
          quantity_on_hand?: number
          received_at?: string
          received_by?: string | null
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_batches_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_batches_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          created_at: string
          description: string
          id: string
          invoice_id: string
          item_type: string
          line_total: number | null
          quantity: number
          reference_id: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          invoice_id: string
          item_type: string
          line_total?: never
          quantity?: number
          reference_id?: string | null
          unit_price: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          invoice_id?: string
          item_type?: string
          line_total?: never
          quantity?: number
          reference_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number
          balance: number | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          invoice_number: string
          notes: string | null
          patient_id: string
          status: string
          total_amount: number
          updated_at: string
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          balance?: never
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          invoice_number: string
          notes?: string | null
          patient_id: string
          status?: string
          total_amount?: number
          updated_at?: string
          visit_id?: string | null
        }
        Update: {
          amount_paid?: number
          balance?: never
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          invoice_number?: string
          notes?: string | null
          patient_id?: string
          status?: string
          total_amount?: number
          updated_at?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      laboratory_requests: {
        Row: {
          assigned_to: string | null
          clinical_notes: string | null
          consultation_id: string | null
          id: string
          patient_id: string
          priority: string
          requested_at: string
          requested_by: string
          status: string
          test_code: string | null
          test_name: string
          updated_at: string
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          clinical_notes?: string | null
          consultation_id?: string | null
          id?: string
          patient_id: string
          priority?: string
          requested_at?: string
          requested_by?: string
          status?: string
          test_code?: string | null
          test_name: string
          updated_at?: string
          visit_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          clinical_notes?: string | null
          consultation_id?: string | null
          id?: string
          patient_id?: string
          priority?: string
          requested_at?: string
          requested_by?: string
          status?: string
          test_code?: string | null
          test_name?: string
          updated_at?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "laboratory_requests_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laboratory_requests_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laboratory_requests_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laboratory_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laboratory_requests_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      laboratory_results: {
        Row: {
          approved_at: string | null
          comments: string | null
          created_at: string
          id: string
          is_abnormal: boolean
          parameter: string
          patient_id: string
          recorded_by: string | null
          reference_range: string | null
          request_id: string
          result_value: string
          reviewed_by: string | null
          status: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          comments?: string | null
          created_at?: string
          id?: string
          is_abnormal?: boolean
          parameter: string
          patient_id: string
          recorded_by?: string | null
          reference_range?: string | null
          request_id: string
          result_value: string
          reviewed_by?: string | null
          status?: string
          unit?: string | null
        }
        Update: {
          approved_at?: string | null
          comments?: string | null
          created_at?: string
          id?: string
          is_abnormal?: boolean
          parameter?: string
          patient_id?: string
          recorded_by?: string | null
          reference_range?: string | null
          request_id?: string
          result_value?: string
          reviewed_by?: string | null
          status?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "laboratory_results_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laboratory_results_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laboratory_results_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "laboratory_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "laboratory_results_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      medicine_unit_conversions: {
        Row: {
          factor_to_base: number
          id: string
          medicine_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          factor_to_base: number
          id?: string
          medicine_id: string
          unit_id: string
        }
        Update: {
          factor_to_base?: number
          id?: string
          medicine_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "medicine_unit_conversions_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medicine_unit_conversions_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "medicine_units"
            referencedColumns: ["id"]
          },
        ]
      }
      medicine_units: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      medicines: {
        Row: {
          base_unit_id: string
          created_at: string
          form: string | null
          generic_name: string | null
          id: string
          is_active: boolean
          name: string
          reorder_level: number
          requires_prescription: boolean
          strength: string | null
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_unit_id: string
          created_at?: string
          form?: string | null
          generic_name?: string | null
          id?: string
          is_active?: boolean
          name: string
          reorder_level?: number
          requires_prescription?: boolean
          strength?: string | null
          unit_price?: number
          updated_at?: string
        }
        Update: {
          base_unit_id?: string
          created_at?: string
          form?: string | null
          generic_name?: string | null
          id?: string
          is_active?: boolean
          name?: string
          reorder_level?: number
          requires_prescription?: boolean
          strength?: string | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medicines_base_unit_id_fkey"
            columns: ["base_unit_id"]
            isOneToOne: false
            referencedRelation: "medicine_units"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          channel: string
          created_at: string
          created_by: string | null
          error: string | null
          id: string
          message: string
          patient_id: string | null
          phone: string | null
          provider: string | null
          provider_reference: string | null
          read_at: string | null
          recipient_user_id: string | null
          related_id: string | null
          related_table: string | null
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          message: string
          patient_id?: string | null
          phone?: string | null
          provider?: string | null
          provider_reference?: string | null
          read_at?: string | null
          recipient_user_id?: string | null
          related_id?: string | null
          related_table?: string | null
          sent_at?: string | null
          status?: string
        }
        Update: {
          channel?: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          message?: string
          patient_id?: string | null
          phone?: string | null
          provider?: string | null
          provider_reference?: string | null
          read_at?: string | null
          recipient_user_id?: string | null
          related_id?: string | null
          related_table?: string | null
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_user_id_fkey"
            columns: ["recipient_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offline_sync_operations: {
        Row: {
          base_version: string | null
          conflict_details: Json | null
          created_at: string
          device_id: string | null
          id: string
          operation: string
          operation_id: string
          payload: NonNullable<Json>
          record_id: string | null
          status: string
          synced_at: string | null
          table_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_version?: string | null
          conflict_details?: Json | null
          created_at?: string
          device_id?: string | null
          id?: string
          operation: string
          operation_id: string
          payload?: NonNullable<Json>
          record_id?: string | null
          status?: string
          synced_at?: string | null
          table_name: string
          user_id?: string
        }
        Update: {
          base_version?: string | null
          conflict_details?: Json | null
          created_at?: string
          device_id?: string | null
          id?: string
          operation?: string
          operation_id?: string
          payload?: NonNullable<Json>
          record_id?: string | null
          status?: string
          synced_at?: string | null
          table_name?: string
          user_id?: string
        }
        Relationships: []
      }
      patients: {
        Row: {
          address: string | null
          blood_group: string | null
          city: string | null
          created_at: string
          created_by: string | null
          date_of_birth: string
          email: string | null
          first_name: string
          id: string
          insurance_number: string | null
          insurance_provider: string | null
          is_active: boolean
          last_name: string
          marital_status: string | null
          national_id: string | null
          notes: string | null
          occupation: string | null
          other_names: string | null
          patient_number: string
          phone: string | null
          phone_normalized: string | null
          sex: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          blood_group?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth: string
          email?: string | null
          first_name: string
          id?: string
          insurance_number?: string | null
          insurance_provider?: string | null
          is_active?: boolean
          last_name: string
          marital_status?: string | null
          national_id?: string | null
          notes?: string | null
          occupation?: string | null
          other_names?: string | null
          patient_number: string
          phone?: string | null
          phone_normalized?: never
          sex: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          blood_group?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string
          email?: string | null
          first_name?: string
          id?: string
          insurance_number?: string | null
          insurance_provider?: string | null
          is_active?: boolean
          last_name?: string
          marital_status?: string | null
          national_id?: string | null
          notes?: string | null
          occupation?: string | null
          other_names?: string | null
          patient_number?: string
          phone?: string | null
          phone_normalized?: never
          sex?: string
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          idempotency_key: string
          invoice_id: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at: string
          payer_phone: string | null
          payment_reference: string
          provider_reference: string | null
          received_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          idempotency_key: string
          invoice_id: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at?: string
          payer_phone?: string | null
          payment_reference: string
          provider_reference?: string | null
          received_by?: string | null
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          idempotency_key?: string
          invoice_id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          paid_at?: string
          payer_phone?: string | null
          payment_reference?: string
          provider_reference?: string | null
          received_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          description: string
          module: string
        }
        ComputedFields: never
        Insert: {
          code: string
          description: string
          module: string
        }
        Update: {
          code?: string
          description?: string
          module?: string
        }
        Relationships: []
      }
      prescription_items: {
        Row: {
          dosage: string
          duration_days: number | null
          frequency: string
          id: string
          instructions: string | null
          medicine_id: string
          prescription_id: string
          quantity: number
          quantity_dispensed: number
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          dosage: string
          duration_days?: number | null
          frequency: string
          id?: string
          instructions?: string | null
          medicine_id: string
          prescription_id: string
          quantity: number
          quantity_dispensed?: number
          unit_id: string
        }
        Update: {
          dosage?: string
          duration_days?: number | null
          frequency?: string
          id?: string
          instructions?: string | null
          medicine_id?: string
          prescription_id?: string
          quantity?: number
          quantity_dispensed?: number
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescription_items_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescription_items_prescription_id_fkey"
            columns: ["prescription_id"]
            isOneToOne: false
            referencedRelation: "prescriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescription_items_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "medicine_units"
            referencedColumns: ["id"]
          },
        ]
      }
      prescriptions: {
        Row: {
          consultation_id: string
          created_at: string
          id: string
          notes: string | null
          patient_id: string
          prescribed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          created_at?: string
          id?: string
          notes?: string | null
          patient_id: string
          prescribed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          consultation_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          patient_id?: string
          prescribed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prescriptions_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_prescribed_by_fkey"
            columns: ["prescribed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          department: string | null
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          preferred_language: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          email?: string | null
          full_name?: string
          id: string
          is_active?: boolean
          phone?: string | null
          preferred_language?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          preferred_language?: string
          updated_at?: string
        }
        Relationships: []
      }
      queue_entries: {
        Row: {
          appointment_id: string | null
          assigned_to: string | null
          called_at: string | null
          checked_in_at: string
          completed_at: string | null
          created_by: string | null
          department: string
          id: string
          notified_at: string | null
          patient_id: string
          priority: string
          queue_date: string
          queue_number: number
          status: Database["public"]["Enums"]["queue_status"]
          updated_at: string
          visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          assigned_to?: string | null
          called_at?: string | null
          checked_in_at?: string
          completed_at?: string | null
          created_by?: string | null
          department?: string
          id?: string
          notified_at?: string | null
          patient_id: string
          priority?: string
          queue_date?: string
          queue_number?: number
          status?: Database["public"]["Enums"]["queue_status"]
          updated_at?: string
          visit_id?: string | null
        }
        Update: {
          appointment_id?: string | null
          assigned_to?: string | null
          called_at?: string | null
          checked_in_at?: string
          completed_at?: string | null
          created_by?: string | null
          department?: string
          id?: string
          notified_at?: string | null
          patient_id?: string
          priority?: string
          queue_date?: string
          queue_number?: number
          status?: Database["public"]["Enums"]["queue_status"]
          updated_at?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "queue_entries_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_entries_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_entries_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_entries_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_code: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          permission_code: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          permission_code?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "role_permissions_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["code"]
          },
        ]
      }
      roles: {
        Row: {
          code: Database["public"]["Enums"]["app_role"]
          description: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          code: Database["public"]["Enums"]["app_role"]
          description?: string | null
          name: string
        }
        Update: {
          code?: Database["public"]["Enums"]["app_role"]
          description?: string | null
          name?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          batch_id: string | null
          created_at: string
          id: string
          medicine_id: string
          movement_type: string
          notes: string | null
          performed_by: string | null
          prescription_item_id: string | null
          quantity_base: number
          quantity_in_unit: number | null
          reference: string | null
          unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          id?: string
          medicine_id: string
          movement_type: string
          notes?: string | null
          performed_by?: string | null
          prescription_item_id?: string | null
          quantity_base: number
          quantity_in_unit?: number | null
          reference?: string | null
          unit_id?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          id?: string
          medicine_id?: string
          movement_type?: string
          notes?: string | null
          performed_by?: string | null
          prescription_item_id?: string | null
          quantity_base?: number
          quantity_in_unit?: number | null
          reference?: string | null
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_medicine_id_fkey"
            columns: ["medicine_id"]
            isOneToOne: false
            referencedRelation: "medicines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_prescription_item_id_fkey"
            columns: ["prescription_item_id"]
            isOneToOne: false
            referencedRelation: "prescription_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "medicine_units"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      visits: {
        Row: {
          appointment_id: string | null
          billing_reference: string
          created_at: string
          created_by: string | null
          department: string
          ended_at: string | null
          id: string
          patient_id: string
          started_at: string
          status: string
          updated_at: string
          visit_number: string
          visit_type: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          billing_reference: string
          created_at?: string
          created_by?: string | null
          department?: string
          ended_at?: string | null
          id?: string
          patient_id: string
          started_at?: string
          status?: string
          updated_at?: string
          visit_number: string
          visit_type?: string
        }
        Update: {
          appointment_id?: string | null
          billing_reference?: string
          created_at?: string
          created_by?: string | null
          department?: string
          ended_at?: string | null
          id?: string
          patient_id?: string
          started_at?: string
          status?: string
          updated_at?: string
          visit_number?: string
          visit_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "visits_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      vital_signs: {
        Row: {
          diastolic_bp: number | null
          height_cm: number | null
          id: string
          notes: string | null
          oxygen_saturation: number | null
          patient_id: string
          pulse_rate: number | null
          recorded_at: string
          recorded_by: string | null
          respiratory_rate: number | null
          systolic_bp: number | null
          temperature_c: number | null
          visit_id: string | null
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          diastolic_bp?: number | null
          height_cm?: number | null
          id?: string
          notes?: string | null
          oxygen_saturation?: number | null
          patient_id: string
          pulse_rate?: number | null
          recorded_at?: string
          recorded_by?: string | null
          respiratory_rate?: number | null
          systolic_bp?: number | null
          temperature_c?: number | null
          visit_id?: string | null
          weight_kg?: number | null
        }
        Update: {
          diastolic_bp?: number | null
          height_cm?: number | null
          id?: string
          notes?: string | null
          oxygen_saturation?: number | null
          patient_id?: string
          pulse_rate?: number | null
          recorded_at?: string
          recorded_by?: string | null
          respiratory_rate?: number | null
          systolic_bp?: number | null
          temperature_c?: number | null
          visit_id?: string | null
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vital_signs_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vital_signs_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vital_signs_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      clinical_roles: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      find_potential_duplicates: {
        Args: {
          _dob: string
          _exclude?: string
          _first_name: string
          _last_name: string
          _phone: string
        }
        Returns: {
          date_of_birth: string
          first_name: string
          id: string
          last_name: string
          patient_number: string
          phone: string
          reason: string
        }[]
      }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      log_record_access: {
        Args: { _record_id: string; _table: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "super_admin"
        | "medical_director"
        | "administrator"
        | "doctor"
        | "nurse"
        | "lab_technician"
        | "pharmacist"
        | "cashier"
      appointment_status:
        | "scheduled"
        | "checked_in"
        | "completed"
        | "cancelled"
        | "no_show"
      payment_method: "cash" | "mtn_momo" | "orange_money" | "insurance"
      queue_status:
        | "waiting"
        | "in_triage"
        | "awaiting_consultation"
        | "in_consultation"
        | "completed"
        | "cancelled"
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
      app_role: [
        "super_admin",
        "medical_director",
        "administrator",
        "doctor",
        "nurse",
        "lab_technician",
        "pharmacist",
        "cashier",
      ],
      appointment_status: [
        "scheduled",
        "checked_in",
        "completed",
        "cancelled",
        "no_show",
      ],
      payment_method: ["cash", "mtn_momo", "orange_money", "insurance"],
      queue_status: [
        "waiting",
        "in_triage",
        "awaiting_consultation",
        "in_consultation",
        "completed",
        "cancelled",
      ],
    },
  },
} as const
