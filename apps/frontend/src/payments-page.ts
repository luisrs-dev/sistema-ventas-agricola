import { Component, OnDestroy, input, output, signal } from '@angular/core';
import type { SessionApi } from './session';
import { WorkerPayments } from './worker-payments';

type Worker = {
  id: string;
  firstNames: string;
  lastNames: string;
  active: boolean;
};

@Component({
  selector: 'app-payments-page',
  templateUrl: './payments-page.html',
  imports: [WorkerPayments],
})
export class PaymentsPage implements OnDestroy {
  readonly api = input.required<SessionApi>();
  readonly sessionEnded = output<void>();
  protected readonly selected = signal<Worker | null>(null);
  protected readonly workers = signal<Worker[]>([]);
  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly highlighted = signal(-1);
  private revision = 0;
  private timer?: ReturnType<typeof setTimeout>;

  ngOnDestroy() {
    this.close();
  }

  protected name(worker: Worker) {
    return worker.firstNames + ' ' + worker.lastNames;
  }

  protected show() {
    if (this.open()) return;
    this.open.set(true);
    this.search(this.selected() ? '' : this.query(), 0);
  }

  protected close() {
    clearTimeout(this.timer);
    this.revision++;
    this.open.set(false);
    this.highlighted.set(-1);
  }

  protected change(value: string) {
    this.query.set(value);
    this.open.set(true);
    this.search(value, 180);
  }

  private search(value: string, delay: number) {
    clearTimeout(this.timer);
    const revision = ++this.revision;
    this.workers.set([]);
    this.highlighted.set(-1);
    this.loading.set(true);
    this.error.set('');
    this.timer = setTimeout(() => void this.load(value, revision), delay);
  }

  private async load(value: string, revision: number) {
    try {
      const params = new URLSearchParams({ q: value.trim(), status: 'all' });
      const { items } = await this.api().call<{ items: Worker[] }>(
        'workers?' + params,
      );
      if (revision === this.revision) this.workers.set(items);
    } catch (error) {
      if (revision !== this.revision) return;
      if (!this.api().authenticated) this.sessionEnded.emit();
      this.error.set(
        error instanceof Error ? error.message : 'No se pudo cargar la lista.',
      );
    } finally {
      if (revision === this.revision) this.loading.set(false);
    }
  }

  protected restoreSelection() {
    this.close();
    const current = this.selected();
    if (current) this.query.set(this.name(current));
  }

  protected select(worker: Worker) {
    this.selected.set(worker);
    this.restoreSelection();
  }

  protected keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      this.restoreSelection();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.show();
      const last = this.workers().length - 1;
      if (last < 0) return;
      const current = this.highlighted();
      const next =
        event.key === 'ArrowDown'
          ? Math.min(last, current + 1)
          : current < 0
            ? last
            : Math.max(0, current - 1);
      this.highlighted.set(next);
      document
        .getElementById('payment-worker-option-' + next)
        ?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && this.open()) {
      event.preventDefault();
      const worker = this.workers()[this.highlighted()];
      if (worker) this.select(worker);
    }
  }
}
