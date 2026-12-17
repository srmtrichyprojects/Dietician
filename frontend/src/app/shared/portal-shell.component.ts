import { Component, OnDestroy, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { PollService } from '../core/poll.service';
import { ConfirmService } from '../core/confirm.service';
import { dateTimeOf } from '../core/util';
import { IconComponent } from './icon.component';

export interface NavItem { label: string; path: string; icon: string; badge?: 'queries' | 'sensory'; }

/**
 * Layout used by every portal: hospital logo at the top of the sidebar, navigation,
 * and ONE Logout button at the bottom (no notifications).
 */
@Component({
  selector: 'app-portal-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent],
  template: `
  <div class="flex h-screen bg-slate-50">
    <aside class="bg-white border-r border-slate-200 flex-col flex-shrink-0 transition-[width] duration-200 overflow-hidden"
           [class]="(mobileBottomNav() ? 'hidden md:flex ' : 'flex ') + (collapsed() ? 'w-20' : 'w-64')">
      <div class="pt-5 pb-4 border-b border-slate-100" [class]="collapsed() ? 'px-2.5' : 'px-4'">
        <div class="flex items-center justify-between" [class]="collapsed() ? 'gap-1' : 'gap-2'">
          <img src="logo.png" alt="Trichy SRM Medical College Hospital & Research Centre" class="select-none"
               [class]="collapsed() ? 'w-7 h-7 object-cover object-left shrink-0' : 'w-44 h-auto min-w-0 flex-1'" />
          <button type="button" (click)="collapsed.set(!collapsed())"
            class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
            aria-label="Toggle sidebar">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
        @if (!collapsed()) {
          <p class="mt-3 text-[11px] font-semibold tracking-widest text-emerald-700 uppercase truncate">{{ portalName() }}</p>
        }
      </div>

      <nav class="flex-1 px-3 py-4 flex flex-col gap-1 overflow-y-auto">
        @for (n of nav(); track n.path) {
          <a [routerLink]="n.path" routerLinkActive #rla="routerLinkActive"
             [title]="collapsed() ? n.label : ''"
             class="relative flex items-center rounded-xl text-sm font-medium transition-all"
             [class]="(collapsed() ? 'justify-center px-2 py-2.5 ' : 'gap-3 px-3 py-2.5 ') + (rla.isActive ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100')">
            <app-icon [name]="n.icon" class="shrink-0" />
            @let b = badgeCount(n.badge);
            @if (!collapsed()) {
              <span class="flex-1 truncate">{{ n.label }}</span>
              @if (b > 0) {
                <span class="text-[11px] font-semibold px-1.5 py-0.5 rounded-full"
                      [class]="rla.isActive ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-700'">{{ b }}</span>
              }
            } @else if (b > 0) {
              <span class="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-amber-400"></span>
            }
          </a>
        }
      </nav>

      <div class="px-3 py-4 border-t border-slate-100">
        <button type="button" (click)="logout()" [title]="collapsed() ? 'Logout' : ''"
          class="w-full flex items-center rounded-xl text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 transition-all"
          [class]="collapsed() ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'">
          <app-icon name="logout" class="shrink-0" />
          @if (!collapsed()) { <span>Logout</span> }
        </button>
      </div>
    </aside>

    <div class="flex-1 flex flex-col min-w-0">
      <header class="h-16 bg-white border-b border-slate-200 flex items-center justify-between flex-shrink-0"
              [class]="mobileBottomNav() ? 'px-4 md:px-8' : 'px-8'">
        @if (headerClickable()) {
          <a [routerLink]="profilePath()" class="flex items-center gap-3 cursor-pointer group min-w-0">
            <div class="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center text-sm font-bold text-emerald-700 select-none shrink-0">{{ user()?.initials }}</div>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">{{ user()?.fullName }}</p>
              <p class="text-xs text-slate-400 truncate">{{ headerSubtitle() }}</p>
            </div>
          </a>
        } @else {
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center text-sm font-bold text-emerald-700 select-none shrink-0">{{ user()?.initials }}</div>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-900 truncate">{{ user()?.fullName }}</p>
              <p class="text-xs font-mono text-slate-400 truncate">{{ headerSubtitle() }}</p>
            </div>
          </div>
        }

        @if (showNotifications()) {
          <div class="relative">
            <button type="button" (click)="notifOpen.set(!notifOpen())"
              class="relative p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              aria-label="Notifications">
              <app-icon name="bell" />
              @if (poll.feed().unread > 0) {
                <span class="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {{ poll.feed().unread > 99 ? '99+' : poll.feed().unread }}
                </span>
              }
            </button>

            @if (notifOpen()) {
              <div class="fixed inset-0 z-30" (click)="notifOpen.set(false)"></div>
              <div class="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl z-40 overflow-hidden fade-in">
                <div class="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span class="text-sm font-semibold text-slate-800">Notifications</span>
                  @if (poll.feed().unread > 0) {
                    <button type="button" (click)="markAllRead()" class="text-xs font-semibold text-emerald-700 hover:text-emerald-900">Mark all read</button>
                  }
                </div>
                <div class="divide-y divide-slate-100">
                  @for (n of poll.feed().items.slice(0, 8); track n.id) {
                    <button type="button" (click)="markOne(n.id, n.isRead)"
                      class="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-2.5">
                      <span class="w-2 h-2 rounded-full mt-1.5 shrink-0" [class]="n.isRead ? 'bg-slate-200' : 'bg-emerald-600'"></span>
                      <div class="min-w-0 flex-1">
                        <p class="text-xs font-semibold text-slate-800 truncate">{{ n.title }}</p>
                        <p class="text-xs text-slate-500 mt-0.5 line-clamp-2">{{ n.body }}</p>
                        <p class="text-[11px] text-slate-400 mt-1">{{ when(n.createdAtUtc) }}</p>
                      </div>
                    </button>
                  } @empty {
                    <p class="px-4 py-8 text-center text-xs text-slate-400">No notifications</p>
                  }
                </div>
              </div>
            }
          </div>
        }
      </header>

      <main class="flex-1 overflow-y-auto" [class]="mobileBottomNav() ? 'p-4 pb-24 md:p-8' : 'p-8'"><router-outlet /></main>
    </div>

    @if (mobileBottomNav()) {
      @if (moreOpen()) {
        <div class="md:hidden fixed inset-0 z-40 bg-slate-900/30" (click)="moreOpen.set(false)"></div>
        <div class="md:hidden fixed bottom-16 right-3 left-3 z-50 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 flex flex-col gap-1 fade-in">
          @for (n of nav().slice(4); track n.path) {
            <a [routerLink]="n.path" routerLinkActive #rlaMore="routerLinkActive" (click)="moreOpen.set(false)"
               class="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-colors"
               [class]="rlaMore.isActive ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'">
              <app-icon [name]="n.icon" class="shrink-0" />
              <span>{{ n.label }}</span>
            </a>
          }
          <button type="button" (click)="moreOpen.set(false); logout()"
            class="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition-colors text-left">
            <app-icon name="logout" class="shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      }
      <nav aria-label="Mobile navigation" class="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 grid"
           [class]="nav().length <= 3 ? 'grid-cols-4' : 'grid-cols-5'">
        @for (n of nav().slice(0, 4); track n.path) {
          <a [routerLink]="n.path" routerLinkActive #rlaMob="routerLinkActive" (click)="moreOpen.set(false)"
             class="flex flex-col items-center justify-center gap-1 py-1 rounded-xl text-[11px] font-medium transition-colors"
             [class]="rlaMob.isActive ? 'text-emerald-700 font-semibold' : 'text-slate-500'">
            <app-icon [name]="n.icon" size="w-5 h-5" />
            <span class="truncate max-w-full px-1">{{ n.label }}</span>
          </a>
        }
        <button type="button" (click)="moreOpen.set(!moreOpen())"
          class="flex flex-col items-center justify-center gap-1 py-1 rounded-xl text-[11px] font-medium transition-colors"
          [class]="moreOpen() || overflowActive() ? 'text-emerald-700 font-semibold' : 'text-slate-500'">
          <app-icon name="more" size="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>
    }
  </div>`
})
export class PortalShellComponent implements OnInit, OnDestroy {
  auth = inject(AuthService);
  poll = inject(PollService);
  private api = inject(ApiService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);

  portalName = input.required<string>();
  nav = input.required<NavItem[]>();
  showNotifications = input(false);
  headerClickable = input(true);
  mobileBottomNav = input(false);

  user = this.auth.user;
  collapsed = signal(false);
  notifOpen = signal(false);
  moreOpen = signal(false);
  when = dateTimeOf;

  overflowActive() { return this.nav().slice(4).some(n => this.router.url.startsWith(n.path)); }

  badgeCount(badge?: 'queries' | 'sensory'): number {
    if (badge === 'queries') return this.poll.feed().pendingQueries;
    if (badge === 'sensory') return this.poll.feed().pendingSensory;
    return 0;
  }

  profilePath = computed(() => this.nav().find(n => n.icon === 'profile')?.path ?? `/${(this.user()?.role ?? '').toLowerCase()}/profile`);

  headerSubtitle = computed(() => {
    const u = this.user();
    if (!u) return '';
    if (u.role === 'Admin') return 'Administrator';
    if (u.role === 'Patient') return u.hospitalId || u.designation;
    if (u.role === 'Nurse') {
      const w = u.wards[0];
      return w ? `${w.department} · ${w.name}` : '';
    }
    return u.designation;
  });

  markOne(id: number, isRead: boolean) {
    if (isRead) return;
    this.api.markRead(id).subscribe(() => this.poll.refreshNow());
  }

  markAllRead() {
    this.api.markAllRead().subscribe(() => this.poll.refreshNow());
  }

  ngOnInit() { if (this.user()?.role !== 'Patient') this.poll.start(); }
  ngOnDestroy() { this.poll.stop(); }

  async logout() {
    if (await this.confirm.ask({ title: 'Logout?', message: 'You will be signed out of NutriCare.', confirmText: 'Logout', danger: true })) this.auth.logout();
  }
}
