// The one list of places. The computer side bar and the phone menu both draw it, with the same names, groups and order,
// so a new section added here shows up on the two. The first group is the one the phone keeps in its bottom dock.
import { LayoutDashboard, Sun, Layers, Sparkles, Target, Inbox, GraduationCap, Stethoscope, Clapperboard, Wallet, ShoppingBasket, TrainFront, Utensils, FileText, PenLine, Lightbulb, CalendarDays, CalendarRange, Kanban, Cog } from 'lucide-react';

export const DAILY = [
  { label: 'Inicio', icon: LayoutDashboard, href: '/inicio' },
  { label: 'Hoy', icon: Sun, href: '/?view=planner&tab=day' }
];

// `view` is a screen the phone app opens without reloading; `phone` is its address there when it differs.
// Hidden for now to keep the app simple: their pages and data stay, only the menu entries (and the goals cards on Inicio) are off.
// To show one again, take its name out of HIDDEN.
export const HIDDEN = ['Objetivos', 'Notas', 'Lienzo'];
export const SHOW_GOALS = !HIDDEN.includes('Objetivos');
const ALL_GROUPS = [
  // The planner is one place with four looks (Hoy is the first, up in the daily block). Each look opens the planner on that tab.
  { title: 'Planificador', items: [
    { label: 'Semana', icon: CalendarDays, href: '/?view=planner&tab=week' },
    { label: 'Mes', icon: CalendarRange, href: '/?view=planner&tab=month' },
    { label: 'Tablero', icon: Kanban, href: '/?view=planner&tab=grid30' },
    { label: 'Inbox', icon: Inbox, href: '/inbox', phone: '/?view=inbox', view: 'inbox' }
  ] },
  { title: 'Áreas', items: [
    { label: 'School', icon: GraduationCap, href: '/school' },
    { label: 'MediLyft', icon: Stethoscope, href: '/medilyft' },
    { label: 'Sumay', icon: Clapperboard, href: '/sumay' }
  ] },
  // Tools of your own life: pages with their own job, not areas of the plan.
  { title: 'Vida', items: [
    { label: 'Finanzas', icon: Wallet, href: '/finanzas' },
    { label: 'Comida', icon: Utensils, href: '/comida' },
    { label: 'Súper', icon: ShoppingBasket, href: '/super' },
    { label: 'Viajes', icon: TrainFront, href: '/viajes' }
  ] },
  // Small and at the end, no title. The motor (rules of the planner) is apart from the planner views.
  { title: '', items: [
    { label: 'Future projects', icon: Lightbulb, href: '/proyectos' },
    { label: 'IRIS', icon: Sparkles, href: '/iris' },
    { label: 'Motor', icon: Cog, href: '/?view=planner&tab=motor' }
  ] },
  // Not in the menu for now (see HIDDEN): their pages and data are still there.
  { title: 'Ideas y notas', items: [
    { label: 'Objetivos', icon: Target, href: '/objetivos' },
    { label: 'Notas', icon: FileText, href: '/?view=notes', view: 'notes' },
    { label: 'Lienzo', icon: PenLine, href: '/?view=board', view: 'board' }
  ] }
];
export const GROUPS = ALL_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !HIDDEN.includes(i.label)) })).filter((g) => g.items.length);
