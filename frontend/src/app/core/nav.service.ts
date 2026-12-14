import { Location } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';

/** "Back" always returns to the page the user came from (any portal, any section); only when the page was opened directly it falls back to `fallback`. */
@Injectable({ providedIn: 'root' })
export class NavService {
  private location = inject(Location);
  private router = inject(Router);

  back(fallback: string) {
    const id = (this.location.getState() as { navigationId?: number } | null)?.navigationId ?? 0;
    if (id > 1) this.location.back(); else void this.router.navigateByUrl(fallback);
  }
}
