'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { getUserBoards, createBoard, deleteBoard } from '@/lib/boards'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import type { User } from '@supabase/supabase-js'
import type { Board } from '@/types/database'

export default function DashboardPage() {
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const [boards, setBoards] = useState<Board[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingBoards, setLoadingBoards] = useState(false)
  const [error, setError] = useState('')
  const [newBoardTitle, setNewBoardTitle] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [boardToDelete, setBoardToDelete] = useState<Board | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const loadBoards = useCallback(async () => {
    setLoadingBoards(true)
    setError('')

    const { data, error } = await getUserBoards()

    if (error) {
      console.error('loadBoards error:', error)
      setError(`Boards could not be loaded: ${error.message}`)
      setLoadingBoards(false)
      return
    }

    setBoards(data || [])
    setLoadingBoards(false)
  }, [])

  useEffect(() => {
    const checkUser = async () => {
      const { data: { user }, error: authError } = await supabase.auth.getUser()

      if (authError) {
        console.error('Auth user error:', authError)
        setError(authError.message)
        setLoading(false)
        router.push('/login')
        return
      }

      if (!user) {
        router.push('/login')
        return
      }

      setUser(user)
      setLoading(false)
      loadBoards()
    }

    checkUser()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.push('/login')
      } else {
        setUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [loadBoards, router])

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!user) {
      console.error('User not authenticated')
      setError('Your session could not be found. Please sign in again.')
      router.push('/login')
      return
    }

    if (!newBoardTitle.trim()) {
      setError('Board title cannot be empty.')
      return
    }

    setIsCreating(true)
    setError('')

    const { data, error } = await createBoard(newBoardTitle.trim(), user.id)

    if (error) {
      console.error('Board create error:', error)
      setError(error.message)
      setIsCreating(false)
      return
    }

    if (data) {
      setBoards((prev) => [data, ...prev])
      setNewBoardTitle('')
    }

    setIsCreating(false)
  }

  const handleDeleteBoard = async () => {
    if (!boardToDelete) return

    setIsDeleting(true)
    setError('')

    const { error } = await deleteBoard(boardToDelete.id)

    if (error) {
      setError('Board could not be deleted.')
      setIsDeleting(false)
      return
    }

    setBoards((prev) => prev.filter((board) => board.id !== boardToDelete.id))
    setBoardToDelete(null)
    setIsDeleting(false)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
          Loading workspace...
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-16 flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-slate-950">TaskFlow</h1>
              <p className="text-sm text-slate-500">Kanban boards for focused project work</p>
            </div>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <span className="min-w-0 truncate text-sm text-slate-600">{user?.email}</span>
              <button
                onClick={handleLogout}
                className="shrink-0 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-950">Boards</h2>
            <p className="mt-1 text-sm text-slate-600">
              Create a board, add workflow columns, then move cards across stages.
            </p>
          </div>

          <form
            onSubmit={handleCreateBoard}
            className="flex w-full flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:flex-row lg:w-auto"
          >
            <input
              type="text"
              value={newBoardTitle}
              onChange={(e) => setNewBoardTitle(e.target.value)}
              placeholder="New board title..."
              className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 lg:w-80"
              disabled={isCreating}
            />
            <button
              type="submit"
              disabled={isCreating || !newBoardTitle.trim()}
              className="rounded-md bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isCreating ? 'Creating...' : 'Create Board'}
            </button>
          </form>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loadingBoards ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-36 animate-pulse rounded-lg border border-slate-200 bg-white" />
            ))}
          </div>
        ) : boards.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm sm:p-12">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h10M4 18h7" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-slate-950">No boards yet</h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Start with one board for your project, then add columns and cards inside it.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((board) => (
              <article
                key={board.id}
                className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => router.push(`/board/${board.id}`)}
                  className="block w-full p-5 text-left"
                >
                  <h3 className="mb-2 break-words text-lg font-semibold text-slate-950">
                    {board.title}
                  </h3>
                  <p className="text-sm text-slate-500">
                    Created {new Date(board.created_at).toLocaleDateString('en-US', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </button>
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-3">
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Board
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setBoardToDelete(board)
                    }}
                    className="text-sm font-medium text-red-600 hover:text-red-800"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(boardToDelete)}
        title="Delete board?"
        description={`This will permanently delete "${boardToDelete?.title || ''}" and all of its columns and cards.`}
        confirmLabel="Delete Board"
        loading={isDeleting}
        onConfirm={handleDeleteBoard}
        onCancel={() => {
          if (!isDeleting) setBoardToDelete(null)
        }}
      />
    </div>
  )
}
