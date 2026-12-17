import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { Subscription, timer, switchMap, catchError, of } from 'rxjs';
import { ApiService } from './api.service';
import { POLL_MS } from './config';
import { NotificationFeed } from './models';

/**
 * Polling (every ~15 s) instead of WebSockets.
 *  - `feed`  : notifications + pending-query count shown in the header
 *  - `tick`  : increases on every poll; pages watch it (effect) to refresh their own lists
 */
@Injectable({ providedIn: 'root' })
export class PollService implements OnDestroy {
  private api = inject(ApiService);
  private sub?: Subscription;

  readonly feed = signal<NotificationFeed>({ unread: 0, pendingQueries: 0, pendingSensory: 0, items: [] });
  readonly tick = signal(0);

  start() {
    this.stop();
    this.sub = timer(0, POLL_MS).pipe(
      switchMap(() => this.api.notifications().pipe(catchError(() => of(null))))
    ).subscribe(f => {
      if (f) this.feed.set(f);
      this.tick.update(n => n + 1);
    });
  }

  stop() { this.sub?.unsubscribe(); this.sub = undefined; this.feed.set({ unread: 0, pendingQueries: 0, pendingSensory: 0, items: [] }); }

  refreshNow() { this.api.notifications().pipe(catchError(() => of(null))).subscribe(f => { if (f) this.feed.set(f); }); }

  ngOnDestroy() { this.sub?.unsubscribe(); }
}
