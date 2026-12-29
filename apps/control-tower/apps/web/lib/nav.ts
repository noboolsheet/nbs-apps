import {
  BookOpen,
  Briefcase,
  CalendarDays,
  FolderKanban,
  GalleryVerticalEnd,
  House,
  ListChecks,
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
/**
 * `icon`: Lucide (plan UI/UX, fase 1), obligatorio porque la barra contraída sólo enseña iconos.
 * `children`: subpáginas que se despliegan bajo la sección (fase 2), en el orden en que se pintan. Cada una debe tener
 * nombre en `PAGE_TITLES` (lo vigila un test), así que aquí sólo va la ruta.
 */
export type NavSection = { key: MessageKey; href: string; icon: LucideIcon; children?: string[] };
export type NavGroup = { key: MessageKey; sections: NavSection[] };

/**
 * Grupos de la barra lateral (plan UI/UX, fase 2): lo mío, el trabajo, lo que consulto, el dinero y la configuración.
 * **Tareas** es sección propia desde la fase 2: antes sólo se llegaba desde Colaboraciones.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    key: 'nav.group.mine',
    sections: [
      { key: 'nav.home', href: '/', icon: House },
      { key: 'nav.calendar', href: '/calendar', icon: CalendarDays },
      { key: 'nav.tasks', href: '/tasks', icon: ListChecks },
    ],
  },
  {
    key: 'nav.group.activity',
    sections: [
      {
        key: 'nav.business',
        href: '/business',
        icon: Briefcase,
        children: [
          '/business/strategic-areas',
          '/business/goals',
          '/business/services',
          '/business/capabilities',
          '/business/processes',
        ],
      },
      { key: 'nav.crm', href: '/crm', icon: Users, children: ['/crm/clients', '/crm/contacts', '/crm/opportunities'] },
      { key: 'nav.projects', href: '/projects', icon: FolderKanban },
      { key: 'nav.portfolio', href: '/portfolio', icon: GalleryVerticalEnd },
    ],
  },
  {
    key: 'nav.group.resources',
    sections: [
      {
        key: 'nav.knowledge',
        href: '/knowledge',
        icon: BookOpen,
        children: [
          '/knowledge/library',
          '/knowledge/inbox',
          '/knowledge/review',
          '/knowledge/decisions',
          '/knowledge/assets',
          '/knowledge/documents',
          '/knowledge/learning',
        ],
      },
    ],
  },
  { key: 'nav.group.admin', sections: [{ key: 'nav.payments', href: '/marifer', icon: Wallet }] },
  {
    key: 'nav.group.config',
    sections: [
      {
        key: 'nav.automation',
        href: '/automation',
        icon: Workflow,
        children: ['/automation/integrations', '/automation/list', '/automation/health'],
      },
      {
        key: 'nav.settings',
        href: '/settings',
        icon: Settings,
        // Fase 9 UI/UX: Ajustes en subpáginas. `/settings` es el Perfil. Este orden es también el de las pestañas de
        // `settings/layout.tsx`, que lo lee de aquí.
        children: [
          '/settings/appearance',
          '/settings/preferences',
          '/settings/organization',
          '/settings/data-management',
          '/settings/archived',
          '/settings/guide',
          '/settings/danger',
        ],
      },
    ],
  },
];

/**
 * Nombre corto de una subpágina **en el menú**, donde ya se ve de qué sección cuelga: «Biblioteca» bajo
 * Conocimiento, no «Biblioteca de conocimiento», que no cabe. El `<h1>`, la ruta y los recientes usan el largo.
 */
const NAV_SHORT: Record<string, MessageKey> = {
  '/knowledge/library': 'nav.short.library',
  '/knowledge/inbox': 'nav.short.inbox',
  '/knowledge/assets': 'nav.short.assets',
  '/settings/guide': 'nav.short.guide',
  '/settings/data-management': 'nav.short.data',
};

export function navLabel(path: string): string | null {
  const short = NAV_SHORT[path];
  return short ? t(short) : staticTitle(path);
}

/** Todas las secciones, en el orden del menú. */
export const NAV_SECTIONS: NavSection[] = NAV_GROUPS.flatMap((g) => g.sections);

/** Contadores de la barra lateral: qué ruta enseña cuál (los calcula `getNavCounts`). */
export type NavCounts = { overdueTasks: number; inboxPending: number };
export const NAV_COUNTS: Record<string, keyof NavCounts> = {
  '/tasks': 'overdueTasks',
  '/knowledge/inbox': 'inboxPending',
};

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
  '/settings/appearance': 'settings.appearanceTitle',
  '/settings/archived': 'settings.archivedTitle',
  '/settings/danger': 'settings.dangerZone',
  '/settings/data-management': 'settings.dataTitle',
  '/settings/guide': 'settings.guideTitleLong',
  '/settings/organization': 'settings.organization',
  '/settings/preferences': 'settings.preferencesTitle',
};

/**
 * Rutas fuera de una sección del menú que cuelgan de una colaboración: sus fichas se presentan como de
 * «Colaboraciones», que es desde donde se llega a ellas.
 */
const PROJECT_CHILDREN = ['/deliverables', '/resources'];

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
