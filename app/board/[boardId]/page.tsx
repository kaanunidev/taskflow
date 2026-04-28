'use client'

import { CSS } from '@dnd-kit/utilities'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { getBoard } from '@/lib/boards'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import {
  createCard,
  createColumn,
  deleteCard,
  deleteColumn,
  getBoardColumns,
  getCardsForColumns,
  updateCard,
  updateCardPositions,
  updateColumn,
  updateColumnPositions,
} from '@/lib/kanban'
import type { User } from '@supabase/supabase-js'
import type { Board, Card, CardPriority, Column } from '@/types/database'

type CardsByColumn = Record<string, Card[]>

const STARTER_COLUMNS = ['To Do', 'In Progress', 'Done']
const PRIORITIES: CardPriority[] = ['low', 'medium', 'high']

const priorityStyles: Record<CardPriority, string> = {
  low: 'bg-slate-100 text-slate-700',
  medium: 'bg-amber-100 text-amber-800',
  high: 'bg-red-100 text-red-700',
}

type DeleteTarget =
  | { type: 'column'; column: Column; cardCount: number }
  | { type: 'card'; card: Card }

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00`))
}

function getDueState(dueDate: string | null) {
  if (!dueDate) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const due = new Date(`${dueDate}T00:00:00`)
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000)

  if (diffDays < 0) return { label: `Overdue ${formatDate(dueDate)}`, className: 'bg-red-50 text-red-700' }
  if (diffDays === 0) return { label: 'Due today', className: 'bg-amber-50 text-amber-800' }
  return { label: `Due ${formatDate(dueDate)}`, className: 'bg-blue-50 text-blue-700' }
}

function getPriorityLabel(priority: CardPriority) {
  return priority.charAt(0).toUpperCase() + priority.slice(1)
}

function normalizePositions(cards: Card[]) {
  return cards.map((card, index) => ({
    ...card,
    position: (index + 1) * 1000,
  }))
}

function normalizeColumnPositions(columns: Column[]) {
  return columns.map((column, index) => ({
    ...column,
    position: (index + 1) * 1000,
  }))
}

function getColumnDropId(columnId: string) {
  return `column:${columnId}`
}

function getColumnSortId(columnId: string) {
  return `column-sort:${columnId}`
}

function getColumnIdFromDropId(dropId: string) {
  return dropId.startsWith('column:') ? dropId.replace('column:', '') : null
}

function getColumnIdFromSortId(sortId: string) {
  return sortId.startsWith('column-sort:') ? sortId.replace('column-sort:', '') : null
}

function SortableCard({
  card,
  dragDisabled,
  highlighted,
  onEdit,
  onDelete,
}: {
  card: Card
  dragDisabled: boolean
  highlighted: boolean
  onEdit: (card: Card) => void
  onDelete: (card: Card) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.id, disabled: dragDisabled })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }
  const dueState = getDueState(card.due_date)
  const priority = card.priority || 'medium'

  return (
    <article
      id={`card-${card.id}`}
      ref={setNodeRef}
      style={style}
      className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition ${
        highlighted ? 'ring-2 ring-amber-400' : ''
      } ${
        isDragging
          ? 'scale-[1.01] opacity-80 shadow-lg ring-2 ring-blue-400'
          : 'hover:-translate-y-0.5 hover:shadow-md'
      }`}
    >
      <div
        className={dragDisabled ? '' : 'cursor-grab touch-none active:cursor-grabbing'}
        {...attributes}
        {...listeners}
      >
        <h3 className="break-words text-sm font-semibold text-slate-950">
          {card.title}
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className={`rounded-full px-2 py-1 text-xs font-medium ${priorityStyles[priority]}`}>
            {getPriorityLabel(priority)}
          </span>
          {dueState && (
            <span className={`rounded-full px-2 py-1 text-xs font-medium ${dueState.className}`}>
              {dueState.label}
            </span>
          )}
        </div>
        {card.description && (
          <p className="mt-2 line-clamp-4 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
            {card.description}
          </p>
        )}
        <p className="mt-3 text-xs text-slate-400">
          Updated {formatDateTime(card.updated_at)}
        </p>
      </div>
      <div className="mt-4 flex justify-end gap-2 text-sm">
        <button
          type="button"
          onClick={() => onEdit(card)}
          className="rounded-md px-2 py-1 font-medium text-blue-700 hover:bg-blue-50"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(card)}
          className="rounded-md px-2 py-1 font-medium text-red-600 hover:bg-red-50"
        >
          Delete
        </button>
      </div>
    </article>
  )
}

function KanbanColumn({
  column,
  cards,
  highlightedColumn,
  highlightedCardId,
  cardTitle,
  cardDescription,
  cardDueDate,
  cardPriority,
  formOpen,
  onFormOpenChange,
  onCardTitleChange,
  onCardDescriptionChange,
  onCardDueDateChange,
  onCardPriorityChange,
  onCreateCard,
  onEditCard,
  onDeleteCard,
  onEditColumn,
  onDeleteColumn,
}: {
  column: Column
  cards: Card[]
  highlightedColumn: boolean
  highlightedCardId: string | null
  cardTitle: string
  cardDescription: string
  cardDueDate: string
  cardPriority: CardPriority
  formOpen: boolean
  onFormOpenChange: (value: boolean) => void
  onCardTitleChange: (value: string) => void
  onCardDescriptionChange: (value: string) => void
  onCardDueDateChange: (value: string) => void
  onCardPriorityChange: (value: CardPriority) => void
  onCreateCard: () => void
  onEditCard: (card: Card) => void
  onDeleteCard: (card: Card) => void
  onEditColumn: (column: Column) => void
  onDeleteColumn: (column: Column) => void
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: getColumnDropId(column.id),
  })
  const {
    attributes,
    listeners,
    setNodeRef: setSortableNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: getColumnSortId(column.id) })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <section
      id={`column-${column.id}`}
      ref={setSortableNodeRef}
      style={style}
      className={`flex h-full w-[min(84vw,320px)] shrink-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-100 shadow-sm transition ${
        isDragging ? 'opacity-80 ring-2 ring-blue-400' : ''
      } ${
        highlightedColumn ? 'ring-2 ring-amber-400' : ''
      }`}
    >
      <div className="border-b border-slate-200 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            className="min-w-0 cursor-grab touch-none text-left active:cursor-grabbing"
            aria-label={`Drag ${column.title} column`}
            {...attributes}
            {...listeners}
          >
            <h2 className="break-words text-base font-semibold text-slate-950">
              {column.title}
            </h2>
            <span className="mt-1 block text-xs text-slate-500">
              Drag to reorder
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full bg-white px-2 py-1 text-xs font-medium text-slate-600">
            {cards.length}
          </span>
            <button
              type="button"
              onClick={() => onEditColumn(column)}
              className="rounded px-1.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDeleteColumn(column)}
              className="rounded px-1.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Delete
            </button>
          </div>
        </div>
      </div>

      <div
        ref={setNodeRef}
        className={`min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 transition-colors ${
          isOver ? 'bg-blue-50 ring-2 ring-inset ring-blue-200' : ''
        }`}
      >
        <SortableContext
          items={cards.map((card) => card.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card) => (
            <SortableCard
              key={card.id}
              card={card}
              dragDisabled={false}
              highlighted={highlightedCardId === card.id}
              onEdit={onEditCard}
              onDelete={onDeleteCard}
            />
          ))}
        </SortableContext>

        {cards.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-4 text-center text-sm text-slate-500">
            Drop cards here
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 p-3">
        {!formOpen ? (
          <button
            type="button"
            onClick={() => onFormOpenChange(true)}
            className="w-full rounded-md border border-dashed border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            Add Card
          </button>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              onCreateCard()
            }}
          >
            <input
              type="text"
              value={cardTitle}
              onChange={(event) => onCardTitleChange(event.target.value)}
              placeholder="New card title..."
              autoFocus
              className="mb-2 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
            />
            <textarea
              value={cardDescription}
              onChange={(event) => onCardDescriptionChange(event.target.value)}
              placeholder="Description (optional)..."
              rows={2}
              className="mb-2 w-full resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
            />
            <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="date"
                value={cardDueDate}
                onChange={(event) => onCardDueDateChange(event.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              />
              <select
                value={cardPriority}
                onChange={(event) => onCardPriorityChange(event.target.value as CardPriority)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {getPriorityLabel(priority)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onFormOpenChange(false)}
                className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!cardTitle.trim()}
                className="flex-1 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}

export default function BoardPage() {
  const router = useRouter()
  const params = useParams()
  const boardId = params.boardId as string

  const [user, setUser] = useState<User | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [columns, setColumns] = useState<Column[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [cardSearch, setCardSearch] = useState('')
  const [highlightedTarget, setHighlightedTarget] = useState<string | null>(null)
  const [newColumnTitle, setNewColumnTitle] = useState('')
  const [newCardTitles, setNewCardTitles] = useState<Record<string, string>>({})
  const [newCardDescriptions, setNewCardDescriptions] = useState<Record<string, string>>({})
  const [newCardDueDates, setNewCardDueDates] = useState<Record<string, string>>({})
  const [newCardPriorities, setNewCardPriorities] = useState<Record<string, CardPriority>>({})
  const [expandedCardForms, setExpandedCardForms] = useState<Record<string, boolean>>({})
  const [editingColumn, setEditingColumn] = useState<Column | null>(null)
  const [editColumnTitle, setEditColumnTitle] = useState('')
  const [editingCard, setEditingCard] = useState<Card | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editDueDate, setEditDueDate] = useState('')
  const [editPriority, setEditPriority] = useState<CardPriority>('medium')
  const boardScrollRef = useRef<HTMLDivElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const cardsByColumn = useMemo<CardsByColumn>(() => {
    return columns.reduce<CardsByColumn>((acc, column) => {
      acc[column.id] = cards
        .filter((card) => card.column_id === column.id)
        .sort((a, b) => a.position - b.position)
      return acc
    }, {})
  }, [cards, columns])

  const normalizedSearch = cardSearch.trim().toLowerCase()
  const searchActive = normalizedSearch.length > 0

  const searchResults = useMemo(() => {
    if (!normalizedSearch) {
      return { columns: [] as Column[], cards: [] as Card[] }
    }

    const matchedColumns = columns.filter((column) =>
      column.title.toLowerCase().includes(normalizedSearch)
    )
    const matchedCards = cards.filter((card) => {
      const haystack = `${card.title} ${card.description || ''} ${card.priority || ''} ${card.due_date || ''}`.toLowerCase()
      return haystack.includes(normalizedSearch)
    })

    return { columns: matchedColumns, cards: matchedCards }
  }, [cards, columns, normalizedSearch])

  const searchResultCount = searchResults.columns.length + searchResults.cards.length

  const loadBoardData = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data: boardData, error: boardError } = await getBoard(boardId)

    if (boardError || !boardData) {
      console.error('Board load error:', boardError)
      setError(boardError?.message || 'Board not found')
      setLoading(false)
      return
    }

    const { data: columnData, error: columnError } = await getBoardColumns(boardId)

    if (columnError) {
      setError(columnError.message)
      setLoading(false)
      return
    }

    const columnIds = (columnData || []).map((column) => column.id)
    const { data: cardData, error: cardError } = await getCardsForColumns(columnIds)

    if (cardError) {
      setError(cardError.message)
      setLoading(false)
      return
    }

    setBoard(boardData)
    setColumns(columnData || [])
    setCards(cardData || [])
    setLoading(false)
  }, [boardId])

  useEffect(() => {
    const checkUserAndLoadBoard = async () => {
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
      await loadBoardData()
    }

    checkUserAndLoadBoard()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        router.push('/login')
      } else {
        setUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [loadBoardData, router])

  const handleCreateColumn = async (event: React.FormEvent) => {
    event.preventDefault()

    if (!newColumnTitle.trim()) return

    setSaving(true)
    setError('')

    const nextPosition = (columns.length + 1) * 1000
    const { data, error } = await createColumn(boardId, newColumnTitle, nextPosition)

    if (error) {
      setError(error.message)
      setSaving(false)
      return
    }

    if (data) {
      setColumns((prev) => [...prev, data])
      setNewColumnTitle('')
    }

    setSaving(false)
  }

  const handleCreateStarterColumns = async () => {
    if (columns.length > 0) return

    setSaving(true)
    setError('')

    const createdColumns: Column[] = []

    for (const [index, title] of STARTER_COLUMNS.entries()) {
      const { data, error } = await createColumn(boardId, title, (index + 1) * 1000)

      if (error) {
        setError(error.message)
        setSaving(false)
        return
      }

      if (data) {
        createdColumns.push(data)
      }
    }

    setColumns(createdColumns)
    setSaving(false)
  }

  const handleCreateCard = async (columnId: string) => {
    const title = newCardTitles[columnId] || ''
    const description = newCardDescriptions[columnId] || ''
    const dueDate = newCardDueDates[columnId] || ''
    const priority = newCardPriorities[columnId] || 'medium'

    if (!title.trim()) return

    setSaving(true)
    setError('')

    const columnCards = cardsByColumn[columnId] || []
    const nextPosition = (columnCards.length + 1) * 1000
    const { data, error } = await createCard(
      columnId,
      title,
      description,
      dueDate,
      priority,
      nextPosition
    )

    if (error) {
      setError(error.message)
      setSaving(false)
      return
    }

    if (data) {
      setCards((prev) => [...prev, data])
      setNewCardTitles((prev) => ({ ...prev, [columnId]: '' }))
      setNewCardDescriptions((prev) => ({ ...prev, [columnId]: '' }))
      setNewCardDueDates((prev) => ({ ...prev, [columnId]: '' }))
      setNewCardPriorities((prev) => ({ ...prev, [columnId]: 'medium' }))
      setExpandedCardForms((prev) => ({ ...prev, [columnId]: false }))
    }

    setSaving(false)
  }

  const handleStartEditColumn = (column: Column) => {
    setEditingColumn(column)
    setEditColumnTitle(column.title)
  }

  const handleUpdateColumn = async (event: React.FormEvent) => {
    event.preventDefault()

    if (!editingColumn) return

    setSaving(true)
    setError('')

    const { data, error } = await updateColumn(editingColumn.id, editColumnTitle)

    if (error) {
      setError(error.message)
      setSaving(false)
      return
    }

    if (data) {
      setColumns((prev) =>
        prev.map((column) => (column.id === data.id ? data : column))
      )
      setEditingColumn(null)
    }

    setSaving(false)
  }

  const handleDeleteColumn = async (column: Column) => {
    const columnCards = cardsByColumn[column.id] || []
    setDeleteTarget({
      type: 'column',
      column,
      cardCount: columnCards.length,
    })
  }

  const confirmDeleteColumn = async (column: Column) => {
    setSaving(true)
    setError('')

    const { error } = await deleteColumn(column.id)

    if (error) {
      setError(error.message)
      setSaving(false)
      return
    }

    setColumns((prev) => prev.filter((item) => item.id !== column.id))
    setCards((prev) => prev.filter((card) => card.column_id !== column.id))
    setNewCardTitles((prev) => {
      const next = { ...prev }
      delete next[column.id]
      return next
    })
    setNewCardDescriptions((prev) => {
      const next = { ...prev }
      delete next[column.id]
      return next
    })
    setNewCardDueDates((prev) => {
      const next = { ...prev }
      delete next[column.id]
      return next
    })
    setNewCardPriorities((prev) => {
      const next = { ...prev }
      delete next[column.id]
      return next
    })
    setExpandedCardForms((prev) => {
      const next = { ...prev }
      delete next[column.id]
      return next
    })
    setSaving(false)
    setDeleteTarget(null)
  }

  const handleStartEditCard = (card: Card) => {
    setEditingCard(card)
    setEditTitle(card.title)
    setEditDescription(card.description || '')
    setEditDueDate(card.due_date || '')
    setEditPriority(card.priority || 'medium')
  }

  const handleUpdateCard = async (event: React.FormEvent) => {
    event.preventDefault()

    if (!editingCard) return

    setSaving(true)
    setError('')

    const { data, error } = await updateCard(editingCard.id, {
      title: editTitle,
      description: editDescription,
      due_date: editDueDate || null,
      priority: editPriority,
    })

    if (error) {
      setError(error.message)
      setSaving(false)
      return
    }

    if (data) {
      setCards((prev) => prev.map((card) => (card.id === data.id ? data : card)))
      setEditingCard(null)
    }

    setSaving(false)
  }

  const handleDeleteCard = async (card: Card) => {
    setDeleteTarget({ type: 'card', card })
  }

  const confirmDeleteCard = async (card: Card) => {
    setSaving(true)
    setError('')

    const { error } = await deleteCard(card.id)

    if (error) {
      setError(error.message)
      setSaving(false)
      return
    }

    setCards((prev) => prev.filter((item) => item.id !== card.id))
    setSaving(false)
    setDeleteTarget(null)
  }

  const getTargetColumnId = (overId: string) => {
    const sortColumnId = getColumnIdFromSortId(overId)

    if (sortColumnId) return sortColumnId

    const dropColumnId = getColumnIdFromDropId(overId)

    if (dropColumnId) return dropColumnId

    return cards.find((card) => card.id === overId)?.column_id || null
  }

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over) return

    const activeId = String(active.id)
    const overId = String(over.id)

    if (activeId === overId) return

    const activeColumnId = getColumnIdFromSortId(activeId)

    if (activeColumnId) {
      const overColumnId =
        getColumnIdFromSortId(overId) || getColumnIdFromDropId(overId)

      if (!overColumnId || activeColumnId === overColumnId) return

      const oldIndex = columns.findIndex((column) => column.id === activeColumnId)
      const newIndex = columns.findIndex((column) => column.id === overColumnId)

      if (oldIndex < 0 || newIndex < 0) return

      const previousColumns = columns
      const reorderedColumns = normalizeColumnPositions(
        arrayMove(columns, oldIndex, newIndex)
      )

      setColumns(reorderedColumns)
      setError('')

      const { error } = await updateColumnPositions(reorderedColumns)

      if (error) {
        setColumns(previousColumns)
        setError(error.message)
      }

      return
    }

    const activeCardId = activeId
    const activeCard = cards.find((card) => card.id === activeCardId)

    if (!activeCard) return

    const sourceColumnId = activeCard.column_id
    const targetColumnId = getTargetColumnId(overId)

    if (!targetColumnId) return

    const previousCards = cards
    const sourceCards = (cardsByColumn[sourceColumnId] || []).filter(
      (card) => card.id !== activeCardId
    )
    const movedCard = {
      ...activeCard,
      column_id: targetColumnId,
    }

    let affectedCards: Card[]

    if (sourceColumnId === targetColumnId) {
      const columnCards = cardsByColumn[sourceColumnId] || []
      const oldIndex = columnCards.findIndex((card) => card.id === activeCardId)
      const newIndex = columnCards.findIndex((card) => card.id === overId)

      if (oldIndex < 0) return

      const reorderedCards =
        newIndex >= 0
          ? arrayMove(columnCards, oldIndex, newIndex)
          : [...sourceCards, movedCard]

      affectedCards = normalizePositions(reorderedCards)
    } else {
      const targetCardsBase = cardsByColumn[targetColumnId] || []
      const overCardIndex = targetCardsBase.findIndex((card) => card.id === overId)
      const targetIndex = overCardIndex >= 0 ? overCardIndex : targetCardsBase.length
      const targetCards = [
        ...targetCardsBase.slice(0, targetIndex),
        movedCard,
        ...targetCardsBase.slice(targetIndex),
      ]

      affectedCards = [
        ...normalizePositions(sourceCards),
        ...normalizePositions(targetCards),
      ]
    }

    const unaffectedCards = cards.filter(
      (card) =>
        card.id !== activeCardId &&
        card.column_id !== sourceColumnId &&
        card.column_id !== targetColumnId
    )

    setCards([...unaffectedCards, ...affectedCards])
    setError('')

    const { error } = await updateCardPositions(affectedCards)

    if (error) {
      setCards(previousCards)
      setError(error.message)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const scrollBoard = (direction: 'left' | 'right') => {
    const container = boardScrollRef.current

    if (!container) return

    const distance = Math.min(container.clientWidth * 0.85, 360)
    container.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    })
  }

  const jumpToBoardItem = (targetId: string) => {
    const element = document.getElementById(targetId)

    if (!element) return

    setHighlightedTarget(targetId)
    element.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
      inline: 'center',
    })

    window.setTimeout(() => setHighlightedTarget(null), 1800)
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
          Loading board...
        </div>
      </div>
    )
  }

  if (error && !board) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="text-center">
          <div className="mb-4 text-red-600">{error}</div>
          <Link href="/dashboard" className="font-medium text-blue-700 hover:text-blue-900">
            Back to dashboard
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-16 flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Link href="/dashboard" className="shrink-0 rounded-md p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-950">
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </Link>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold text-slate-950">{board?.title}</h1>
                <p className="text-sm text-slate-500">Board workspace</p>
              </div>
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
            <h2 className="text-2xl font-bold text-slate-950">Kanban Board</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Drag cards between workflow stages. Column and card order is saved after every move.
            </p>
          </div>

          <form onSubmit={handleCreateColumn} className="flex w-full flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:flex-row lg:w-auto">
            <input
              type="text"
              value={newColumnTitle}
              onChange={(event) => setNewColumnTitle(event.target.value)}
              placeholder="New column title..."
              className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 lg:w-72"
            />
            <button
              type="submit"
              disabled={saving || !newColumnTitle.trim()}
              className="shrink-0 rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add Column
            </button>
          </form>
        </div>

        {error && (
          <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        {columns.length > 0 && (
          <div className="mb-4 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Search board</span>
                <input
                  type="search"
                  value={cardSearch}
                  onChange={(event) => setCardSearch(event.target.value)}
                  placeholder="Search columns, card titles, or descriptions..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                />
              </label>
              <div className="flex items-center justify-between gap-3 text-sm text-slate-600 sm:justify-end">
                <span>
                  {searchActive
                    ? `${searchResults.cards.length} cards - ${searchResults.columns.length} columns`
                    : `${cards.length} total cards`}
                </span>
                {searchActive && (
                  <button
                    type="button"
                    onClick={() => setCardSearch('')}
                    className="rounded-md border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            {searchActive && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                {searchResultCount === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
                    No matching columns or cards.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {searchResults.columns.map((column) => (
                      <button
                        key={`column-result-${column.id}`}
                        type="button"
                        onClick={() => jumpToBoardItem(`column-${column.id}`)}
                        className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-left transition hover:border-blue-300 hover:bg-blue-100"
                      >
                        <div className="text-xs font-medium uppercase tracking-wide text-blue-700">
                          Column
                        </div>
                        <div className="mt-1 break-words font-semibold text-slate-950">
                          {column.title}
                        </div>
                        <div className="mt-2 text-xs text-slate-500">
                          Click to jump to this column
                        </div>
                      </button>
                    ))}
                    {searchResults.cards.map((card) => {
                      const parentColumn = columns.find(
                        (column) => column.id === card.column_id
                      )
                      const priority = card.priority || 'medium'
                      const dueState = getDueState(card.due_date)

                      return (
                        <button
                          key={`card-result-${card.id}`}
                          type="button"
                          onClick={() => jumpToBoardItem(`card-${card.id}`)}
                          className="rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md"
                        >
                          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Card in {parentColumn?.title || 'column'}
                          </div>
                          <div className="mt-1 break-words font-semibold text-slate-950">
                            {card.title}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <span className={`rounded-full px-2 py-1 text-xs font-medium ${priorityStyles[priority]}`}>
                              {getPriorityLabel(priority)}
                            </span>
                            {dueState && (
                              <span className={`rounded-full px-2 py-1 text-xs font-medium ${dueState.className}`}>
                                {dueState.label}
                              </span>
                            )}
                          </div>
                          {card.description && (
                            <p className="mt-2 line-clamp-2 break-words text-sm text-slate-600">
                              {card.description}
                            </p>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {columns.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm sm:p-12">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-slate-950">No columns yet</h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Add your first workflow stage, then create cards and move them through the board.
            </p>
            <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleCreateStarterColumns}
                disabled={saving}
                className="rounded-md bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create Starter Columns'}
              </button>
              <button
                type="button"
                onClick={() => setNewColumnTitle('Backlog')}
                className="rounded-md border border-slate-300 px-5 py-2 font-medium text-slate-700 hover:bg-slate-50"
              >
                Start Manually
              </button>
            </div>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragEnd={handleDragEnd}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {columns.length} columns
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => scrollBoard('left')}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label="Scroll board left"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => scrollBoard('right')}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label="Scroll board right"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
            <div
              ref={boardScrollRef}
              className="-mx-4 flex h-[calc(100dvh-280px)] min-h-[460px] gap-4 overflow-x-auto overscroll-x-contain px-4 pb-4 sm:mx-0 sm:h-[calc(100dvh-260px)] sm:min-h-[500px] sm:px-0"
            >
              <SortableContext
                items={columns.map((column) => getColumnSortId(column.id))}
                strategy={horizontalListSortingStrategy}
              >
                {columns.map((column) => (
                  <KanbanColumn
                    key={column.id}
                    column={column}
                    cards={cardsByColumn[column.id] || []}
                    highlightedColumn={highlightedTarget === `column-${column.id}`}
                    highlightedCardId={
                      highlightedTarget?.startsWith('card-')
                        ? highlightedTarget.replace('card-', '')
                        : null
                    }
                    cardTitle={newCardTitles[column.id] || ''}
                    cardDescription={newCardDescriptions[column.id] || ''}
                    cardDueDate={newCardDueDates[column.id] || ''}
                    cardPriority={newCardPriorities[column.id] || 'medium'}
                    formOpen={Boolean(expandedCardForms[column.id])}
                    onFormOpenChange={(value) =>
                      setExpandedCardForms((prev) => ({ ...prev, [column.id]: value }))
                    }
                    onCardTitleChange={(value) =>
                      setNewCardTitles((prev) => ({ ...prev, [column.id]: value }))
                    }
                    onCardDescriptionChange={(value) =>
                      setNewCardDescriptions((prev) => ({ ...prev, [column.id]: value }))
                    }
                    onCardDueDateChange={(value) =>
                      setNewCardDueDates((prev) => ({ ...prev, [column.id]: value }))
                    }
                    onCardPriorityChange={(value) =>
                      setNewCardPriorities((prev) => ({ ...prev, [column.id]: value }))
                    }
                    onCreateCard={() => handleCreateCard(column.id)}
                    onEditCard={handleStartEditCard}
                    onDeleteCard={handleDeleteCard}
                    onEditColumn={handleStartEditColumn}
                    onDeleteColumn={handleDeleteColumn}
                  />
                ))}
              </SortableContext>
            </div>
          </DndContext>
        )}
      </main>

      {editingColumn && (
        <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-950/50 p-3 sm:items-center sm:p-4">
          <form
            onSubmit={handleUpdateColumn}
            className="max-h-[calc(100dvh-24px)] w-full max-w-md overflow-y-auto rounded-lg bg-white p-5 shadow-xl"
          >
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-slate-950">Edit Column</h2>
              <p className="mt-1 text-sm text-slate-600">
                Rename this workflow stage without changing its cards.
              </p>
            </div>
            <label className="mb-5 block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Column title</span>
              <input
                type="text"
                value={editColumnTitle}
                onChange={(event) => setEditColumnTitle(event.target.value)}
                autoFocus
                className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEditingColumn(null)}
                className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !editColumnTitle.trim()}
                className="rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Column'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingCard && (
        <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-950/50 p-3 sm:items-center sm:p-4">
          <form
            onSubmit={handleUpdateCard}
            className="max-h-[calc(100dvh-24px)] w-full max-w-xl overflow-hidden rounded-lg bg-white shadow-xl"
          >
            <div className="border-b border-slate-200 px-5 py-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-950">Edit Card</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Update the task title and add useful implementation notes.
                  </p>
                  <p className="mt-2 text-xs font-medium text-slate-400">
                    Last updated {formatDateTime(editingCard.updated_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCard(null)}
                  className="shrink-0 rounded-md px-2 py-1 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="max-h-[calc(100dvh-130px)] overflow-y-auto p-5">
              <label className="mb-4 block">
                <span className="mb-1 block text-sm font-medium text-slate-700">Title</span>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  autoFocus
                  className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                />
              </label>
              <label className="mb-5 block">
                <span className="mb-1 block text-sm font-medium text-slate-700">Description</span>
                <textarea
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                  rows={6}
                  placeholder="Acceptance criteria, links, notes..."
                  className="w-full resize-none rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                />
              </label>
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Due date</span>
                  <input
                    type="date"
                    value={editDueDate}
                    onChange={(event) => setEditDueDate(event.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Priority</span>
                  <select
                    value={editPriority}
                    onChange={(event) => setEditPriority(event.target.value as CardPriority)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
                  >
                    {PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {getPriorityLabel(priority)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditingCard(null)}
                  className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !editTitle.trim()}
                  className="rounded-md bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Card'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === 'column'
            ? 'Delete column?'
            : 'Delete card?'
        }
        description={
          deleteTarget?.type === 'column'
            ? deleteTarget.cardCount > 0
              ? `This will permanently delete "${deleteTarget.column.title}" and its ${deleteTarget.cardCount} cards.`
              : `This will permanently delete "${deleteTarget.column.title}".`
            : deleteTarget?.type === 'card'
              ? `This will permanently delete "${deleteTarget.card.title}".`
              : ''
        }
        confirmLabel={
          deleteTarget?.type === 'column' ? 'Delete Column' : 'Delete Card'
        }
        loading={saving}
        onConfirm={() => {
          if (deleteTarget?.type === 'column') {
            confirmDeleteColumn(deleteTarget.column)
            return
          }

          if (deleteTarget?.type === 'card') {
            confirmDeleteCard(deleteTarget.card)
          }
        }}
        onCancel={() => {
          if (!saving) setDeleteTarget(null)
        }}
      />
    </div>
  )
}
