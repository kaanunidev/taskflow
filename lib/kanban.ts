import { supabase } from './supabase/client'
import type { Card, CardPriority, Column } from '@/types/database'

type Result<T> = Promise<{ data: T | null; error: Error | null }>

export async function getBoardColumns(boardId: string): Result<Column[]> {
  try {
    const { data, error } = await supabase
      .from('columns')
      .select('*')
      .eq('board_id', boardId)
      .order('position', { ascending: true })

    if (error) throw new Error(error.message)

    return { data, error: null }
  } catch (error) {
    console.error('Columns load error:', error)
    return { data: null, error: error as Error }
  }
}

export async function getCardsForColumns(columnIds: string[]): Result<Card[]> {
  try {
    if (columnIds.length === 0) {
      return { data: [], error: null }
    }

    const { data, error } = await supabase
      .from('cards')
      .select('*')
      .in('column_id', columnIds)
      .order('position', { ascending: true })

    if (error) throw new Error(error.message)

    return { data, error: null }
  } catch (error) {
    console.error('Cards load error:', error)
    return { data: null, error: error as Error }
  }
}

export async function createColumn(
  boardId: string,
  title: string,
  position: number
): Result<Column> {
  try {
    const trimmedTitle = title.trim()

    if (!trimmedTitle) {
      throw new Error('Column title cannot be empty')
    }

    const { data, error } = await supabase
      .from('columns')
      .insert({
        board_id: boardId,
        title: trimmedTitle,
        position,
      })
      .select()
      .single()

    if (error) {
      console.error('Column create error:', error)
      throw new Error(error.message)
    }

    return { data, error: null }
  } catch (error) {
    console.error('createColumn error:', error)
    return { data: null, error: error as Error }
  }
}

export async function updateColumn(columnId: string, title: string): Result<Column> {
  try {
    const trimmedTitle = title.trim()

    if (!trimmedTitle) {
      throw new Error('Column title cannot be empty')
    }

    const { data, error } = await supabase
      .from('columns')
      .update({ title: trimmedTitle })
      .eq('id', columnId)
      .select()
      .single()

    if (error) {
      console.error('Column update error:', error)
      throw new Error(error.message)
    }

    return { data, error: null }
  } catch (error) {
    console.error('updateColumn error:', error)
    return { data: null, error: error as Error }
  }
}

export async function deleteColumn(columnId: string): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.from('columns').delete().eq('id', columnId)

    if (error) {
      console.error('Column delete error:', error)
      throw new Error(error.message)
    }

    return { error: null }
  } catch (error) {
    console.error('deleteColumn error:', error)
    return { error: error as Error }
  }
}

export async function updateColumnPositions(columns: Column[]): Promise<{ error: Error | null }> {
  try {
    const updates = columns.map((column) =>
      supabase
        .from('columns')
        .update({ position: column.position })
        .eq('id', column.id)
    )

    const results = await Promise.all(updates)
    const failed = results.find((result) => result.error)

    if (failed?.error) {
      console.error('Column position update error:', failed.error)
      throw new Error(failed.error.message)
    }

    return { error: null }
  } catch (error) {
    console.error('updateColumnPositions error:', error)
    return { error: error as Error }
  }
}

export async function createCard(
  columnId: string,
  title: string,
  description: string,
  dueDate: string,
  priority: CardPriority,
  position: number
): Result<Card> {
  try {
    const trimmedTitle = title.trim()
    const trimmedDescription = description.trim()

    if (!trimmedTitle) {
      throw new Error('Card title cannot be empty')
    }

    const { data, error } = await supabase
      .from('cards')
      .insert({
        column_id: columnId,
        title: trimmedTitle,
        description: trimmedDescription || null,
        due_date: dueDate || null,
        priority,
        position,
      })
      .select()
      .single()

    if (error) {
      console.error('Card create error:', error)
      throw new Error(error.message)
    }

    return { data, error: null }
  } catch (error) {
    console.error('createCard error:', error)
    return { data: null, error: error as Error }
  }
}

export async function updateCard(
  cardId: string,
  updates: Pick<Card, 'title' | 'description' | 'due_date' | 'priority'>
): Result<Card> {
  try {
    const trimmedTitle = updates.title.trim()

    if (!trimmedTitle) {
      throw new Error('Card title cannot be empty')
    }

    const { data, error } = await supabase
      .from('cards')
      .update({
        title: trimmedTitle,
        description: updates.description?.trim() || null,
        due_date: updates.due_date || null,
        priority: updates.priority,
      })
      .eq('id', cardId)
      .select()
      .single()

    if (error) {
      console.error('Card update error:', error)
      throw new Error(error.message)
    }

    return { data, error: null }
  } catch (error) {
    console.error('updateCard error:', error)
    return { data: null, error: error as Error }
  }
}

export async function deleteCard(cardId: string): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase.from('cards').delete().eq('id', cardId)

    if (error) {
      console.error('Card delete error:', error)
      throw new Error(error.message)
    }

    return { error: null }
  } catch (error) {
    console.error('deleteCard error:', error)
    return { error: error as Error }
  }
}

export async function updateCardPositions(cards: Card[]): Promise<{ error: Error | null }> {
  try {
    const updates = cards.map((card) =>
      supabase
        .from('cards')
        .update({
          column_id: card.column_id,
          position: card.position,
        })
        .eq('id', card.id)
    )

    const results = await Promise.all(updates)
    const failed = results.find((result) => result.error)

    if (failed?.error) {
      console.error('Card position update error:', failed.error)
      throw new Error(failed.error.message)
    }

    return { error: null }
  } catch (error) {
    console.error('updateCardPositions error:', error)
    return { error: error as Error }
  }
}
