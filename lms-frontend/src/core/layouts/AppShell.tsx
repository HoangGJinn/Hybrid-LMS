import { useEffect } from 'react';
import { NavLink, Outlet, useNavigation } from 'react-router';
import {
  GraduationCap,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { useCurrentUser, useLogout } from '@features/auth';
import type { UserRole } from '@core/types/auth.types';
import { NotificationBell } from '@features/notifications';
import { useUiStore } from '@core/store/useUiStore';
import { homeByRole, navByRole, type NavItem } from '@core/config/navigation';
import { cn } from '@shared/utils/cn';
import Breadcrumbs from './Breadcrumbs';
import { ThemeToggle } from '@features/theme';
import ScrollToTopButton from '@shared/components/ScrollToTopButton';

const initials = (name?: string) =>
  (name ?? 'Guest')
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

const SidebarLink = ({
  item,
  role,
  collapsed,
  nested = false,
  onNavigate,
}: {
  item: NavItem;
  role: UserRole;
  collapsed: boolean;
  nested?: boolean;
  onNavigate?: () => void;
}) => {
  const { label, to, icon: Icon } = item;
  return (
    <NavLink
      to={to}
      end={to === homeByRole[role]}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={({ isActive }) =>
        cn(
          'flex items-center rounded-xl font-medium no-underline transition-colors',
          nested ? 'py-2 text-[13px]' : 'py-2.5 text-sm',
          collapsed ? 'justify-center px-0' : 'gap-3 px-3',
          isActive
            ? 'bg-card text-brand shadow-sm'
            : 'text-sidebar-foreground/80 hover:bg-white/40 hover:text-sidebar-foreground dark:hover:bg-white/10',
        )
      }
    >
      <Icon className={cn('shrink-0', nested ? 'h-3.5 w-3.5' : 'h-4 w-4')} />
      {!collapsed && <span className="whitespace-nowrap">{label}</span>}
    </NavLink>
  );
};

const SidebarBody = ({
  role,
  collapsed = false,
  onNavigate,
  onToggle,
}: {
  role: UserRole;
  collapsed?: boolean;
  onNavigate?: () => void;
  /** Only passed on desktop: renders the collapse/expand button at the bottom. */
  onToggle?: () => void;
}) => {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <>
      <div
        className={cn(
          'flex h-14 items-center gap-3',
          collapsed ? 'justify-center px-2' : 'px-5',
        )}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card text-brand shadow-sm">
          <GraduationCap className="h-5 w-5" />
        </div>
        {!collapsed && (
          <span className="whitespace-nowrap text-lg font-bold">Hybrid LMS</span>
        )}
      </div>
      <nav
        className={cn(
          'flex-1 space-y-1 overflow-y-auto py-2',
          collapsed ? 'px-2' : 'px-3',
        )}
        aria-label="Main navigation"
      >
        {navByRole[role].map((item) => (
          <div key={item.to} className="space-y-1">
            <SidebarLink
              item={item}
              role={role}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
            {item.children && (
              <div
                className={cn(
                  'space-y-1',
                  collapsed
                    ? 'border-t border-white/15 pt-1'
                    : 'ml-5 border-l border-white/25 pl-2',
                )}
              >
                {item.children.map((child) => (
                  <SidebarLink
                    key={child.to}
                    item={child}
                    role={role}
                    collapsed={collapsed}
                    nested
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      {onToggle && (
        <div
          className={cn(
            'border-t border-white/15 py-3',
            collapsed ? 'px-2' : 'px-3',
          )}
        >
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            title={`${collapsed ? 'Mở rộng' : 'Thu gọn'} sidebar (Ctrl+B)`}
            className={cn(
              'flex w-full items-center rounded-xl border-0 bg-transparent py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-white/40 hover:text-sidebar-foreground dark:hover:bg-white/10',
              collapsed ? 'justify-center px-0' : 'gap-3 px-3',
            )}
          >
            <ToggleIcon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="whitespace-nowrap">Thu gọn</span>}
          </button>
        </div>
      )}
    </>
  );
};

const AppShell = () => {
  const { data: user } = useCurrentUser();
  const { mutate: logout } = useLogout();
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const isNavigating = useNavigation().state === 'loading';
  const role = user?.role ?? 'STUDENT';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'b') return;
      const el = e.target as HTMLElement | null;
      // không chặn Ctrl+B (in đậm) khi đang gõ trong ô nhập liệu
      if (el?.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      toggleSidebar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebar]);

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        id="app-sidebar"
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-[width] duration-200 motion-reduce:transition-none md:flex',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <SidebarBody
          role={role}
          collapsed={collapsed}
          onToggle={toggleSidebar}
        />
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 cursor-default border-0 bg-foreground/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-sidebar text-sidebar-foreground shadow-xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-4 rounded-md border-0 bg-transparent p-1"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarBody
              role={role}
              onNavigate={() => setMobileNavOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b bg-card/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="rounded-md border-0 bg-transparent p-2 hover:bg-accent md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-brand">
              {role === 'LECTURER' ? 'Lecturer Portal' : 'Student Portal'}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <NotificationBell />
            <div className="ml-1 hidden text-right sm:block">
              <p className="m-0 text-sm font-medium">
                {user?.fullName ?? 'Guest'}
              </p>
              <p className="m-0 text-xs text-muted-foreground">
                {user?.email}
              </p>
            </div>
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
              aria-hidden="true"
            >
              {initials(user?.fullName)}
            </div>
            <button
              type="button"
              onClick={() => logout()}
              aria-label="Sign out"
              className="rounded-md border-0 bg-transparent p-2 hover:bg-accent"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        {isNavigating && (
          <div
            role="progressbar"
            aria-label="Loading page"
            className="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-primary"
          />
        )}
        <main className="min-w-0 flex-1 overflow-x-clip px-4 py-3 sm:px-6 sm:py-4">
          <Breadcrumbs />
          <Outlet />
        </main>
      </div>
      <ScrollToTopButton />
    </div>
  );
};

export default AppShell;