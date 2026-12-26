// The one list of places. The computer side bar and the phone menu both draw it, with the same names, groups and order,
// so a new section added here shows up on the two. The first group is the one the phone keeps in its bottom dock.
import { LayoutDashboard, Sun, Layers, Sparkles, CalendarRange, Target, Inbox, GraduationCap, Stethoscope, Clapperboard, Wallet, ShoppingBasket, TrainFront, ChartColumn, Utensils, FileText, PenLine, Lightbulb } from 'lucide-react';

export const DAILY = [
  { label: 'Inicio', icon: LayoutDashboard, href: '/inicio' },
  { label: 'Hoy', icon: Sun, href: '/?view=planner&tab=day' },
  { label: 'Áreas', icon: Layers, href: '/areas' },
  { label: 'IRIS', icon: Sparkles, href: '/iris' }
];

// `view` is a screen the phone app opens without reloading; `phone` is its address there when it differs.
// Hidden for now to keep the app simple: their pages and data stay, only the menu entries (and the goals cards on Inicio) are off.
// To show one again, take its name out of HIDDEN.
export const HIDDEN = ['Objetivos', 'Notas', 'Lienzo'];
export const SHOW_GOALS = !HIDDEN.includes('Objetivos');
const ALL_GROUPS = [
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
export const GROUPS = ALL_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !HIDDEN.includes(i.label)) })).filter((g) => g.items.length);
