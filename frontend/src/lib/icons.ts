export const ICON_NAMES = [
  'LayoutDashboard', 'Search', 'Kanban', 'Building2', 'Users', 'Activity', 'UserRound', 'Settings', 'LogOut', 'Ellipsis', 'Target',
  'PenLine', 'Send', 'BellRing', 'CalendarClock', 'PartyPopper', 'CircleX', 'Hourglass',
  'Sparkles', 'BookmarkCheck', 'EyeOff', 'CalendarX',
  'ArrowDown', 'Minus', 'ArrowUp', 'Star', 'CircleDashed',
  'GraduationCap', 'Award', 'Briefcase', 'FileText', 'Building', 'HousePlus', 'House', 'MapPin', 'Calendar', 'Timer', 'Clock',
  'Mail', 'Phone', 'MessagesSquare', 'Ticket', 'CircleEllipsis',
  'Plus', 'Pencil', 'Trash2', 'Check', 'X', 'ArrowRight', 'ArrowLeft', 'ChevronRight', 'ChevronLeft', 'ChevronDown',
  'MoveRight', 'ExternalLink', 'Copy', 'RotateCw', 'SlidersHorizontal', 'Eye', 'Save', 'Link', 'KeyRound', 'Bell', 'AlarmClock',
  'Lock', 'Wrench', 'CalendarRange', 'LoaderCircle',
  'Info', 'CircleCheck', 'TriangleAlert', 'CircleAlert',
  'Sunrise', 'Sun', 'Sunset', 'Hand',
  'Globe', 'Landmark', 'Rss', 'Bot',
  'Inbox', 'CircleCheckBig', 'SearchX',
] as const;

export type IconName = (typeof ICON_NAMES)[number];
