import { Component, input, output, signal } from '@angular/core';
import { ApiError, type SessionApi } from './session';

type Choice = { id: string; label: string };
type WorkerChoice = { id: string; firstNames: string; lastNames: string };
type ProductChoice = { id: string; name: string };
type Delivery = {
  id: string;
  workerName: string;
  productName: string;
  productionDate: string;
  quantity: string;
  appliedRate: string;
  generatedAmount: string;
  version: number;
  voidedAt: string | null;
  notes: string | null;
};
type FormValues = Record<string, FormDataEntryValue>;

@Component({ selector: 'app-production', templateUrl: './production.html' })
export class Production {
  readonly api = input.required<SessionApi>();
  readonly admin = input.required<boolean>();
  readonly sessionEnded = output<void>();
  protected readonly section = signal<'capture' | 'list'>('capture');
  protected readonly workers = signal<Choice[]>([]);
  protected readonly products = signal<Choice[]>([]);
  protected readonly worker = signal<Choice | null>(null);
  protected readonly product = signal<Choice | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly saved = signal<Delivery | null>(null);
  protected readonly pending = signal<{ key: string; body: FormValues } | null>(
    null,
  );
  protected readonly records = signal<Delivery[]>([]);
  protected readonly editing = signal<Delivery | null>(null);
  protected readonly voiding = signal<Delivery | null>(null);
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  private filters = new URLSearchParams();
  private readonly money = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
  });
  private readonly formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago',
  });

  protected today() {
    return this.formatter.format(new Date());
  }
  protected amount(value: string) {
    return this.money.format(BigInt(value));
  }
  protected decimal(value: string) {
    return value.replace('.', ',');
  }

  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await action();
    } catch (error) {
      if (!this.api().authenticated && !this.pending())
        this.sessionEnded.emit();
      this.error.set(
        this.pending()
          ? 'No se pudo confirmar el guardado. Reintenta la misma entrega.'
          : error instanceof Error
            ? error.message
            : 'No se pudo completar la solicitud.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected search(
    event: SubmitEvent,
    kind: 'workers' | 'products',
    query: string,
  ) {
    event.preventDefault();
    void this.run(async () => {
      const params = new URLSearchParams({ q: query.trim() });
      if (kind === 'workers') {
        const result = await this.api().call<{ items: WorkerChoice[] }>(
          'workers?' + params,
        );
        this.workers.set(
          result.items.map(({ id, firstNames, lastNames }) => ({
            id,
            label: firstNames + ' ' + lastNames,
          })),
        );
      } else {
        const result = await this.api().call<{ items: ProductChoice[] }>(
          'products?' + params,
        );
        this.products.set(
          result.items.map(({ id, name }) => ({ id, label: name })),
        );
      }
    });
  }

  protected capture(
    event: SubmitEvent,
    form: HTMLFormElement,
    ...clear: (HTMLInputElement | HTMLTextAreaElement)[]
  ) {
    event.preventDefault();
    if (this.busy() || this.pending()) return;
    if (!this.worker() || !this.product()) {
      this.error.set('Selecciona un trabajador y un producto.');
      return;
    }
    const body = this.deliveryFields(form);
    body.workerId = this.worker()!.id;
    body.productId = this.product()!.id;
    this.pending.set({ key: crypto.randomUUID(), body });
    this.retry(...clear);
  }

  protected retry(...clear: (HTMLInputElement | HTMLTextAreaElement)[]) {
    const pending = this.pending();
    if (!pending) return;
    void this.run(async () => {
      try {
        const result = await this.api().call<Delivery>(
          'production-records',
          'POST',
          pending.body,
          pending.key,
        );
        this.pending.set(null);
        this.saved.set(result);
        this.worker.set(null);
        for (const field of clear) field.value = '';
        requestAnimationFrame(() =>
          document.getElementById('delivery-worker-search')?.focus(),
        );
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status >= 400 &&
          error.status < 500 &&
          error.status !== 401
        )
          this.pending.set(null);
        throw error;
      }
    });
  }

  protected open(section: 'capture' | 'list') {
    this.section.set(section);
    this.error.set('');
    this.notice.set('');
    if (section === 'list') this.load(1);
  }

  private async list(page: number) {
    const params = new URLSearchParams(this.filters);
    params.set('page', String(page));
    const data = await this.api().call<{
      items: Delivery[];
      totalCount: number;
    }>('production-records?' + params);
    if (page > 1 && !data.items.length) {
      await this.list(Math.max(1, Math.ceil(data.totalCount / 25)));
      return;
    }
    this.records.set(data.items);
    this.total.set(data.totalCount);
    this.page.set(page);
  }

  protected load(page: number) {
    void this.run(() => this.list(page));
  }

  protected filter(event: SubmitEvent, form: HTMLFormElement) {
    event.preventDefault();
    this.filters = new URLSearchParams();
    new FormData(form).forEach((value, key) => {
      if (typeof value === 'string' && value) this.filters.set(key, value);
    });
    this.load(1);
  }

  private deliveryFields(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    for (const key of ['quantity', 'appliedRate'])
      data[key] = String(data[key]).trim().replace(',', '.');
    return data;
  }

  protected correct(
    event: SubmitEvent,
    form: HTMLFormElement,
    record: Delivery,
  ) {
    event.preventDefault();
    void this.run(async () => {
      await this.api().call('production-records/' + record.id, 'PATCH', {
        ...this.deliveryFields(form),
        version: record.version,
      });
      this.editing.set(null);
      await this.list(this.page());
      this.notice.set('Entrega corregida.');
    });
  }

  protected voidDelivery(event: SubmitEvent, record: Delivery, reason: string) {
    event.preventDefault();
    void this.run(async () => {
      await this.api().call(
        'production-records/' + record.id + '/void',
        'POST',
        { version: record.version, reason },
      );
      this.voiding.set(null);
      await this.list(this.page());
      this.notice.set('Entrega anulada.');
    });
  }
}
