import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  /** red confirm button (logout, decline, …) */
  danger?: boolean;
}

/** Every action button asks first: `if (!(await this.confirm.ask({ title: 'Freeze chart?' }))) return;` */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);

  ask(o: ConfirmOptions): Promise<boolean> {
    return new Promise(resolve => {
      // a second dialog while one is open cancels the first
      this.current()?.resolve(false);
      this.current.set({ ...o, resolve });
    });
  }

  answer(ok: boolean) { const c = this.current(); this.current.set(null); c?.resolve(ok); }
}
