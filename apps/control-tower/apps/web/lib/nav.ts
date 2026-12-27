import {
  BookOpen,
  Briefcase,
  CalendarDays,
  FolderKanban,
  GalleryVerticalEnd,
  House,
  Settings,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { t, type MessageKey } from './i18n';

/**
 * Mapa de navegación: fuente única de las secciones del menú y del nombre de cada página fija.
 *
 * Lo usan la barra lateral (las secciones) y «Más usados» (el nombre y la sección de cada acceso). Antes «Más usados»
 * leía el `<h1>` del DOM al navegar y, por carreras con el render, guardaba el título de **otra** página: salían tres
 * «Inicio» que llevaban a Integraciones, Automatizaciones y Biblioteca (F-44). Ahora el nombre de una página fija sale
 * de aquí y el DOM sólo se lee en las fichas con id, cuyo título es un dato.
 */
/** `icon`: Lucide (plan UI/UX, fase 1). El menú no es sólo texto, y la barra contraída de la fase 2 lo necesita. */
export type NavSection = { key: MessageKey; href: string; icon: LucideIcon };

export const NAV_SECTIONS: NavSection[] = [
  { key: 'nav.home', href: '/', icon: House },
  { key: 'nav.calendar', href: '/calendar', icon: CalendarDays },
  { key: 'nav.business', href: '/business', icon: Briefcase },
  { key: 'nav.crm', href: '/crm', icon: Users },
  { key: 'nav.projects', href: '/projects', icon: FolderKanban },
  { key: 'nav.knowledge', href: '/knowledge', icon: BookOpen },
  { key: 'nav.portfolio', href: '/portfolio', icon: GalleryVerticalEnd },
  { key: 'nav.payments', href: '/marifer', icon: Wallet },
  { key: 'nav.automation', href: '/automation', icon: Workflow },
  { key: 'nav.settings', href: '/settings', icon: Settings },
];

/** Nombre de cada página fija que no es una sección del menú (subpáginas). Misma clave que su `<h1>`. */
export const PAGE_TITLES: Record<string, MessageKey> = {
  '/automation/health': 'home.systemHealth',
  '/automation/integrations': 'home.integrations',
  '/automation/list': 'automation.listTitle',
  '/business/capabilities': 'business.capabilitiesTitle',
  '/business/goals': 'business.goalsTitle',
  '/business/processes': 'business.processesTitle',
  '/business/services': 'business.servicesTitle',
  '/business/strategic-areas': 'business.areasTitle',
  '/crm/clients': 'home.metricClients',
  '/crm/contacts': 'crm.contactsTitle',
  '/crm/opportunities': 'crm.opportunitiesTitle',
  '/crm/opportunities/tasks': 'crm.presalesTasksTitle',
  '/knowledge/assets': 'knowledge.assetsTitle',
  '/knowledge/decisions': 'decisions.title',
  '/knowledge/documents': 'documents.title',
  '/knowledge/inbox': 'knowledge.inboxTitle',
  '/knowledge/learning': 'knowledge.learningPathTitle',
  '/knowledge/library': 'knowledge.libraryCardTitle',
  '/knowledge/review': 'review.title',
  '/settings/archived': 'settings.archivedTitle',
  '/settings/guide': 'settings.guideTitleLong',
  '/tasks': 'tasks.allTitle',
};

/**
 * Rutas fuera de una sección del menú que cuelgan de una colaboración: sus fichas se presentan como de
 * «Colaboraciones», que es desde donde se llega a ellas.
 */
const PROJECT_CHILDREN = ['/tasks', '/deliverables', '/resources'];

export function isNavSection(path: string): boolean {
  return NAV_SECTIONS.some((s) => s.href === path);
}

/** La sección del menú a la que pertenece una ruta, o `null` si no cuelga de ninguna. */
export function sectionOf(path: string): NavSection | null {
  if (PROJECT_CHILDREN.some((p) => path === p || path.startsWith(`${p}/`))) {
    return NAV_SECTIONS.find((s) => s.href === '/projects') ?? null;
  }
  return (
    NAV_SECTIONS.filter((s) => s.href !== '/').find((s) => path === s.href || path.startsWith(`${s.href}/`)) ?? null
  );
}

/** Nombre fijo de una ruta (sección o subpágina). `null` = es una ficha con id: su nombre es el del registro. */
export function staticTitle(path: string): string | null {
  const section = NAV_SECTIONS.find((s) => s.href === path);
  if (section) return t(section.key);
  const key = PAGE_TITLES[path];
  return key ? t(key) : null;
}

export type Crumb = { label: string; href: string };

/**
 * Ruta de navegación de una página: sus **antepasados**, nunca ella misma (su nombre ya es el `<h1>`). Sale de la
 * sección del menú y de las subpáginas fijas que haya por el camino: `/crm/clients/<id>` → CRM › Clientes. Una
 * sección del menú no tiene antepasados. La pinta `Breadcrumbs` en el shell, así que ninguna página la declara.
 */
export function breadcrumbs(path: string): Crumb[] {
  const section = sectionOf(path);
  if (!section || path === section.href) return [];
  const crumbs: Crumb[] = [{ label: t(section.key), href: section.href }];
  const parts = path.split('/').filter(Boolean);
  for (let i = 1; i < parts.length; i++) {
    const prefix = `/${parts.slice(0, i).join('/')}`;
    if (prefix === section.href) continue;
    const label = staticTitle(prefix);
    if (label) crumbs.push({ label, href: prefix });
  }
  return crumbs;
}
