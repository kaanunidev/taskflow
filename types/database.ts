export interface Database {
  public: {
    Tables: {
      boards: {
        Row: Board
        Insert: BoardInsert
        Update: BoardUpdate
        Relationships: []
      }
      columns: {
        Row: Column
        Insert: ColumnInsert
        Update: ColumnUpdate
        Relationships: []
      }
      cards: {
        Row: Card
        Insert: CardInsert
        Update: CardUpdate
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Board = {
  id: string
  user_id: string
  title: string
  description: string | null
  created_at: string
  updated_at: string
}

export type BoardInsert = {
  user_id: string
  title: string
  description?: string | null
  id?: string
  created_at?: string
  updated_at?: string
}

export type BoardUpdate = Partial<BoardInsert>

export type Column = {
  id: string
  board_id: string
  title: string
  position: number
  created_at: string
  updated_at: string
}

export type ColumnInsert = Omit<Column, 'id' | 'created_at' | 'updated_at'> & {
  id?: string
  created_at?: string
  updated_at?: string
}

export type ColumnUpdate = Partial<ColumnInsert>

export type Card = {
  id: string
  column_id: string
  title: string
  description: string | null
  due_date: string | null
  priority: CardPriority
  position: number
  created_at: string
  updated_at: string
}

export type CardPriority = 'low' | 'medium' | 'high'

export type CardInsert = Omit<Card, 'id' | 'created_at' | 'updated_at'> & {
  id?: string
  created_at?: string
  updated_at?: string
}

export type CardUpdate = Partial<CardInsert>
