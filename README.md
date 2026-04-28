# TaskFlow

TaskFlow is a Trello-style Kanban project management app built for the hiring case. Users can create boards, manage workflow columns, create cards, and move work across columns with drag-and-drop. Card and column order is persisted in Supabase so the board state survives refreshes.

## Tech Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- Supabase Auth
- Supabase PostgreSQL with RLS
- dnd-kit
- Vercel

## Features

- Email/password register and login with Supabase Auth
- Protected dashboard
- Board create/list/delete
- Column create/edit/delete
- Column drag-and-drop ordering
- Card create/edit/delete
- Card drag-and-drop within the same column and across columns
- Persistent `position` ordering after refresh
- Card title, description, priority, and due date
- Overdue / due today / due date badges
- Board search with result cards that jump to the matching card or column
- Mobile-friendly horizontal board navigation
- Custom delete confirmation dialogs
- Starter columns: `To Do`, `In Progress`, `Done`

## Data Model

```txt
auth.users
  -> boards(user_id)
      -> columns(board_id, position)
          -> cards(column_id, position, priority, due_date)
```

The database schema is available in:

```txt
supabase/schema.sql
```

The schema includes:

- `boards`, `columns`, and `cards` tables
- indexes for ownership and ordering queries
- `updated_at` triggers
- grants for the `authenticated` role
- RLS policies so users can only access their own boards, columns, and cards

Warning: `supabase/schema.sql` drops and recreates the TaskFlow tables.

## Drag-and-Drop Choice

TaskFlow uses `dnd-kit` because it is actively maintained, works well with modern React, supports pointer and keyboard sensors, and is flexible enough for nested Kanban interactions. Native browser drag-and-drop has weaker mobile behavior, and older libraries such as `react-beautiful-dnd` are no longer a good maintenance choice.

## Ordering Strategy

Columns and cards both store a numeric `position`.

After a drag operation, the affected list is normalized:

```txt
1000, 2000, 3000, ...
```

For cards, TaskFlow stores:

- `column_id`
- `position`

When a card is moved between columns, both the source and target columns are recalculated and saved. When a column is moved, only column positions are recalculated. This keeps refresh persistence simple and reliable for the scope of the case.

## Local Setup

Install dependencies:

```bash
npm install
```

Create `.env.local`:

```txt
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Create the database schema in Supabase SQL Editor using:

```txt
supabase/schema.sql
```

Run the app:

```bash
npm run dev
```

Open:

```txt
http://localhost:3000
```

## Build

```bash
npm run lint
npm run build
```

## Vercel Deployment

Add these environment variables in Vercel:

```txt
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
```

Then deploy the Next.js project to Vercel.

## Manual Test Checklist

- Register a new user
- Log in and reach the dashboard
- Create a board
- Delete a board with the custom confirmation dialog
- Create starter columns
- Create a custom column
- Edit and delete a column
- Drag columns and refresh to confirm order persistence
- Create cards with title, description, priority, and due date
- Edit and delete cards
- Drag cards inside the same column
- Drag cards across columns
- Refresh and confirm card order and column placement are preserved
- Search for a column, card title, description, priority, or date
- Click a search result and confirm it scrolls to the real item
- Check mobile layout with horizontal column navigation

## Scope Notes

The project focuses on a reliable core Kanban experience rather than broad collaboration features. Board sharing, assignees, comments, and activity history are natural next steps, but were intentionally left out to keep the core drag-and-drop and persistence flow stable.
