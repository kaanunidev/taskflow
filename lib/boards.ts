import { supabase } from './supabase/client'
import type { Board } from '@/types/database'

export async function getUserBoards(): Promise<{ data: Board[] | null; error: Error | null }> {
  try {
    const { data, error } = await supabase
      .from('boards')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Supabase select error:', error)
      throw new Error(`Boardlar yuklenirken hata: ${error.message}`)
    }

    return { data, error: null }
  } catch (error) {
    console.error('getUserBoards error:', error)
    return { data: null, error: error as Error }
  }
}

export async function createBoard(
  title: string,
  userId: string
): Promise<{ data: Board | null; error: Error | null }> {
  try {
    const trimmedTitle = title.trim()

    if (!trimmedTitle) {
      throw new Error('Board title cannot be empty')
    }

    if (!userId) {
      throw new Error('User session was not found')
    }

    const { data, error } = await supabase
      .from('boards')
      .insert({
        title: trimmedTitle,
        user_id: userId,
      })
      .select()
      .single()

    if (error) {
      console.error('Board create error:', error)
      throw new Error(error.message)
    }

    return { data: data as Board, error: null }
  } catch (error) {
    console.error('createBoard error:', error)
    return { data: null, error: error as Error }
  }
}

export async function deleteBoard(boardId: string): Promise<{ error: Error | null }> {
  try {
    const { error } = await supabase
      .from('boards')
      .delete()
      .eq('id', boardId)

    if (error) throw error

    return { error: null }
  } catch (error) {
    return { error: error as Error }
  }
}

export async function getBoard(boardId: string): Promise<{ data: Board | null; error: Error | null }> {
  try {
    const { data, error } = await supabase
      .from('boards')
      .select('*')
      .eq('id', boardId)
      .single()

    if (error) throw error

    return { data, error: null }
  } catch (error) {
    return { data: null, error: error as Error }
  }
}
