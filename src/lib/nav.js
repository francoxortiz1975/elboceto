// The one list of places. The computer side bar and the phone menu both draw it, with the same names, groups and order,
// so a new section added here shows up on the two. The first group is the one the phone keeps in its bottom dock.
import { LayoutDashboard, Sun, LayoutGrid, Sparkles, CalendarRange, Target, Inbox, GraduationCap, Stethoscope, Clapperboard, Wallet, ShoppingBasket, TrainFront, ChartColumn, Utensils, FileText, PenLine, Lightbulb } from 'lucide-react';

export const DAILY = [
  { label: 'Inicio', icon: LayoutDashboard, href: '/inicio' },
  { label: 'Hoy', icon: Sun, href: '/?view=planner&tab=day' },
  { label: 'Áreas', icon: LayoutGrid, href: '/areas' },
  { label: 'IRIS', icon: Sparkles, href: '/iris' }
];

// `view` is a screen the phone app opens without reloading; `phone` is its address there when it differs.
export const GROUPS = [
  { title: 'Planificar', items: [
    { label: 'Planificador', icon: CalendarRange, href: '/?view=planner&tab=board', view: 'plan' },
    { label: 'Objetivos', icon: Target, href: '/objetivos' },
    { label: 'Semana', icon: ChartColumn, href: '/semana' },
    { label: 'Inbox', icon: Inbox, href: '/inbox', phone: '/?view=inbox', view: 'inbox' }
  ] },
  { title: 'Mis áreas', items: [
    { label: 'School', icon: GraduationCap, href: '/school' },
    { label: 'MediLyft', icon: Stethoscope, href: '/medilyft' },
    { label: 'Sumay', icon: Clapperboard, href: '/sumay' },
    { label: 'Finanzas', icon: Wallet, href: '/finanzas' },
    { label: 'Comida', icon: Utensils, href: '/comida' },
    { label: 'Súper', icon: ShoppingBasket, href: '/super' },
    { label: 'Viajes', icon: TrainFront, href: '/viajes' }
  ] },
  { title: 'Ideas y notas', items: [
    { label: 'Notas', icon: FileText, href: '/?view=notes', view: 'notes' },
    { label: 'Lienzo', icon: PenLine, href: '/?view=board', view: 'board' },
    { label: 'Future projects', icon: Lightbulb, href: '/proyectos' }
  ] }
];
