import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react'
import type { FilterKey } from '@/engine/types'
import type { SortKey } from '@/engine/selectors'

/*
  UI state that the download engine neither knows nor cares about:
  the active filter, search phrase, sort, the one expanded row, the
  open dialogs, and toasts. Kept separate from engine state so the
  engine stays a pure domain object.
*/

export type DialogKind =
  | null
  | { kind: 'add'; initialText?: string }
  | { kind: 'settings' }
  | { kind: 'transfer'; id: string }
  | { kind: 'rename'; id: string }
  | { kind: 'destination'; id: string }
  | { kind: 'confirm'; id: string; intent: 'remove' | 'deleteFile' }
  | { kind: 'shortcuts' }

export interface Toast {
  id: number
  title: string
  detail?: string
  action?: { label: string; run: () => void }
}

export interface UiState {
  filter: FilterKey
  search: string
  searchOpen: boolean
  sortKey: SortKey
  sortAsc: boolean
  expandedId: string | null
  focusedId: string | null
  dialog: DialogKind
  toasts: Toast[]
  dragId: string | null
  dragOverId: string | null
}

type UiAction =
  | { type: 'setFilter'; filter: FilterKey }
  | { type: 'toggleFilter'; filter: FilterKey }
  | { type: 'resetFilters' }
  | { type: 'setSearch'; search: string; open?: boolean }
  | { type: 'setSearchOpen'; open: boolean }
  | { type: 'setSort'; key: SortKey; asc?: boolean }
  | { type: 'toggleExpanded'; id: string }
  | { type: 'collapse' }
  | { type: 'focus'; id: string | null }
  | { type: 'openDialog'; dialog: DialogKind }
  | { type: 'closeDialog' }
  | { type: 'toast'; toast: Omit<Toast, 'id'> }
  | { type: 'dismissToast'; id: number }
  | { type: 'drag'; id: string | null; overId?: string | null }

let toastSeq = 0

const initial: UiState = {
  filter: 'all',
  search: '',
  searchOpen: false,
  // The settled default order: active · failed · queued · paused ·
  // completed, with the array order the user controls as the tie-break.
  sortKey: 'default',
  sortAsc: false,
  // All downloads start collapsed; the screen shows the whole queue.
  expandedId: null,
  focusedId: null,
  dialog: null,
  toasts: [],
  dragId: null,
  dragOverId: null,
}

function reducer(state: UiState, action: UiAction): UiState {
  switch (action.type) {
    case 'setFilter':
      return { ...state, filter: action.filter }
    case 'toggleFilter':
      return { ...state, filter: state.filter === action.filter ? 'all' : action.filter }
    case 'resetFilters':
      return { ...state, filter: 'all', search: '' }
    case 'setSearch':
      return {
        ...state,
        search: action.search,
        searchOpen: action.open === undefined ? state.searchOpen : action.open,
      }
    case 'setSearchOpen':
      return {
        ...state,
        searchOpen: action.open,
        search: action.open ? state.search : '',
      }
    case 'setSort':
      return {
        ...state,
        sortKey: action.key,
        sortAsc: action.asc === undefined ? state.sortAsc : action.asc,
      }
    case 'toggleExpanded':
      return {
        ...state,
        expandedId: state.expandedId === action.id ? null : action.id,
        focusedId: action.id,
      }
    case 'collapse':
      return { ...state, expandedId: null }
    case 'focus':
      return { ...state, focusedId: action.id }
    case 'openDialog':
      return { ...state, dialog: action.dialog }
    case 'closeDialog':
      return { ...state, dialog: null }
    case 'toast':
      return {
        ...state,
        toasts: [...state.toasts.slice(-2), { ...action.toast, id: ++toastSeq }],
      }
    case 'dismissToast':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) }
    case 'drag':
      return {
        ...state,
        dragId: action.id,
        dragOverId: action.overId === undefined ? state.dragOverId : action.overId,
      }
  }
}

interface UiContextValue extends UiState {
  dispatch: (action: UiAction) => void
  toast: (toast: Omit<Toast, 'id'>) => void
}

const UiContext = createContext<UiContextValue | null>(null)

export function UiProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial)
  const toast = useCallback((t: Omit<Toast, 'id'>) => dispatch({ type: 'toast', toast: t }), [])
  const value = useMemo(() => ({ ...state, dispatch, toast }), [state, toast])
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>
}

export function useUi(): UiContextValue {
  const ctx = useContext(UiContext)
  if (!ctx) throw new Error('UiProvider is missing')
  return ctx
}
