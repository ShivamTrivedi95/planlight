import {
  ArrowBendDownRightIcon, ArrowUUpLeftIcon, ArrowUUpRightIcon, CalendarBlankIcon, CaretDoubleUpIcon, CaretDownIcon, CaretUpIcon, ChartBarHorizontalIcon, CheckCircleIcon,
  CircleHalfIcon, CircleIcon, CrosshairSimpleIcon, EyeIcon, FlagPennantIcon, KanbanIcon, ListBulletsIcon, MinusIcon, WarningIcon, type Icon, type IconWeight,
} from '@phosphor-icons/react'
import { PRIORITY_NAMES, STATUS_NAMES, type Priority, type Status } from './engine/items.ts'

/* Every icon is from Phosphor. The ones that mean something in the data are chosen here, once. */

const STATUS: Record<Status, [Icon, IconWeight]> = { todo: [CircleIcon, 'bold'], doing: [CircleHalfIcon, 'fill'], review: [EyeIcon, 'fill'], done: [CheckCircleIcon, 'fill'] }
const PRIORITY: Record<Priority, Icon> = { urgent: CaretDoubleUpIcon, high: CaretUpIcon, medium: MinusIcon, low: CaretDownIcon }

export function StatusIcon({ status, named }: { status: Status; named?: boolean }) {
  const [I, weight] = STATUS[status]
  return <I className={`status ${status}`} weight={weight} aria-hidden={!named} aria-label={named ? STATUS_NAMES[status] : undefined} />
}
export function PriorityIcon({ priority, named }: { priority: Priority; named?: boolean }) {
  const I = PRIORITY[priority]
  return <I className={`priority ${priority}`} weight="bold" aria-hidden={!named} aria-label={named ? `${PRIORITY_NAMES[priority]} priority` : undefined} />
}

export const VIEW_ICONS = { list: ListBulletsIcon, board: KanbanIcon, gantt: ChartBarHorizontalIcon }
export { ArrowDownIcon as SortDown, ArrowUpIcon as SortUp, ColumnsIcon as Columns, DownloadSimpleIcon as Save, FileCsvIcon as File, LampIcon as Lamp, MoonIcon as Moon, StackIcon as Stack, SunIcon as Sun, TextAaIcon as Letters, TrashIcon as Delete, UploadSimpleIcon as Load, ArrowsDownUpIcon as Sorted, RowsIcon as Grouped, FunnelSimpleIcon as Funnel } from '@phosphor-icons/react'
export { CalendarDotsIcon as Week, CalendarXIcon as NoDates, ClockCounterClockwiseIcon as History, SidebarSimpleIcon as Side, StackSimpleIcon as All, UserCircleDashedIcon as NoOwner } from '@phosphor-icons/react'
export { ArrowBendDownRightIcon as Waits, ArrowUUpLeftIcon as Undo, ArrowUUpRightIcon as Redo, CalendarBlankIcon as Dates, CrosshairSimpleIcon as Today, FlagPennantIcon as Flag, WarningIcon as Late }
export { CaretDownIcon as Down, CaretLeftIcon as Left, CaretRightIcon as Right, CheckIcon as Check, MagnifyingGlassIcon as Search, MinusIcon as Minus, PathIcon as Chain, PlusIcon as Plus, QuestionIcon as Help, SlidersHorizontalIcon as Options, XIcon as Close } from '@phosphor-icons/react'
