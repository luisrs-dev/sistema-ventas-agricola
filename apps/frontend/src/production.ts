import {
  Component,
  OnDestroy,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { ApiError, type SessionApi } from './session';
import { readWorkerQr } from './worker-qr';
import { WorkerQrScanner } from './worker-qr-scanner';

type PickerKind = 'workers' | 'products';
type Choice = { id: string; label: string };
type WorkerChoice = { id: string; firstNames: string; lastNames: string };
type ProductChoice = {
  id: string;
  name: string;
  suggestedPricePerKg: string | null;
  latestPricePerKg: string | null;
};
type ProductOption = Choice &
  Pick<ProductChoice, 'suggestedPricePerKg' | 'latestPricePerKg'>;
type Delivery = {
  workerName: string;
  productName: string;
  generatedAmount: string;
};
type FormValues = Record<string, FormDataEntryValue>;

function scaledDecimal(value: string, decimals: number) {
  const normalized = value.trim().replace(',', '.');
  if (
    !new RegExp(`^\\d{1,${12 - decimals}}(?:\\.\\d{1,${decimals}})?$`).test(
      normalized,
    )
  )
    return null;
  const [whole, fraction = ''] = normalized.split('.');
  const units = BigInt(whole + fraction.padEnd(decimals, '0'));
  return units > 0n ? units : null;
}

@Component({
  selector: 'app-production',
  templateUrl: './production.html',
  imports: [WorkerQrScanner],
})
export class Production implements OnDestroy {
  readonly api = input.required<SessionApi>();
  readonly admin = input.required<boolean>();
  readonly sessionEnded = output<void>();
  protected readonly pickers = [
    {
      kind: 'workers',
      label: 'Trabajador',
      placeholder: 'Escribe un nombre o apellido',
      empty: 'No se encontraron trabajadores activos.',
    },
    {
      kind: 'products',
      label: 'Fruta o verdura',
      placeholder: 'Escribe el nombre del producto',
      empty: 'No se encontraron productos activos.',
    },
  ] as const;
  protected readonly options = signal<(Choice | ProductOption)[]>([]);
  protected readonly workerQuery = signal('');
  protected readonly productQuery = signal('');
  protected readonly openPicker = signal<PickerKind | null>(null);
  protected readonly optionsLoading = signal(false);
  protected readonly optionsError = signal('');
  protected readonly activeOption = signal(-1);
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchRevision = 0;
  protected readonly worker = signal<Choice | null>(null);
  protected readonly scannerOpen = signal(false);
  protected readonly product = signal<ProductOption | null>(null);
  protected readonly draftRate = signal('');
  protected readonly draftQuantity = signal('');
  protected readonly draftDate = signal('');
  protected readonly estimatedAmount = computed(() => {
    const quantity = scaledDecimal(this.draftQuantity(), 3);
    const rate = scaledDecimal(this.draftRate(), 2);
    if (quantity === null || rate === null) return null;
    // Kilos en milésimas y precio en centésimas. Redondeo al peso, mitad hacia arriba.
    return ((quantity * rate + 50_000n) / 100_000n).toString();
  });
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly saved = signal<Delivery | null>(null);
  protected readonly pending = signal<{ key: string; body: FormValues } | null>(
    null,
  );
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

  ngOnDestroy() {
    this.closeOptions();
  }

  protected openOptions(kind: PickerKind) {
    if (this.pending() || this.openPicker() === kind) return;
    this.openPicker.set(kind);
    this.queueSearch(kind, this.selected(kind) ? '' : this.query(kind)(), 0);
  }

  protected closeOptions() {
    this.openPicker.set(null);
    clearTimeout(this.searchTimer);
    this.searchRevision++;
    this.activeOption.set(-1);
  }

  protected query(kind: PickerKind) {
    return kind === 'workers' ? this.workerQuery : this.productQuery;
  }

  protected selected(kind: PickerKind) {
    return kind === 'workers' ? this.worker() : this.product();
  }

  protected changeQuery(kind: PickerKind, value: string) {
    if (kind === 'workers') {
      this.worker.set(null);
    } else {
      if (this.product()) this.draftRate.set('');
      this.product.set(null);
    }
    this.query(kind).set(value);
    this.openPicker.set(kind);
    this.queueSearch(kind, value, 180);
  }

  private queueSearch(kind: PickerKind, query: string, delay: number) {
    clearTimeout(this.searchTimer);
    const revision = ++this.searchRevision;
    this.options.set([]);
    this.activeOption.set(-1);
    this.optionsLoading.set(true);
    this.optionsError.set('');
    this.searchTimer = setTimeout(() => {
      void this.loadOptions(kind, query, revision);
    }, delay);
  }

  private async loadOptions(kind: PickerKind, query: string, revision: number) {
    try {
      const params = new URLSearchParams({ q: query.trim(), status: 'active' });
      const path = kind + '?' + params;
      const options =
        kind === 'workers'
          ? (await this.api().call<{ items: WorkerChoice[] }>(path)).items.map(
              ({ id, firstNames, lastNames }) => ({
                id,
                label: firstNames + ' ' + lastNames,
              }),
            )
          : (await this.api().call<{ items: ProductChoice[] }>(path)).items.map(
              ({ id, name, suggestedPricePerKg, latestPricePerKg }) => ({
                id,
                label: name,
                suggestedPricePerKg,
                latestPricePerKg,
              }),
            );
      if (revision === this.searchRevision) this.options.set(options);
    } catch (error) {
      if (revision !== this.searchRevision) return;
      this.optionsError.set(
        error instanceof Error ? error.message : 'No se pudo cargar la lista.',
      );
    } finally {
      if (revision === this.searchRevision) this.optionsLoading.set(false);
    }
  }

  protected selectOption(kind: PickerKind, choice: Choice | ProductOption) {
    if (kind === 'workers') {
      this.worker.set(choice);
    } else if ('suggestedPricePerKg' in choice) {
      this.product.set(choice);
      this.resetRate();
    }
    this.query(kind).set(choice.label);
    this.closeOptions();
    if (this.worker() && this.product() && !this.draftQuantity()) {
      document.getElementById('delivery-quantity')?.focus();
    }
  }

  protected changeWorker() {
    this.worker.set(null);
    this.workerQuery.set('');
    this.draftQuantity.set('');
    requestAnimationFrame(() =>
      document.getElementById('delivery-workers-search')?.focus(),
    );
  }

  protected scanWorker(value: string) {
    this.scannerOpen.set(false);
    if (this.busy() || this.pending()) return;
    const id = readWorkerQr(value);
    if (this.worker() && this.worker()?.id !== id) {
      this.worker.set(null);
      this.workerQuery.set('');
      this.draftQuantity.set('');
    }
    void this.run(async () => {
      if (!id)
        throw new Error(
          'Ese QR no corresponde a un trabajador de Control Cosecha.',
        );
      const worker = await this.api().call<WorkerChoice & { active: boolean }>(
        'workers/' + id,
      );
      if (!worker.active) throw new Error('El trabajador está inactivo.');
      this.selectOption('workers', {
        id: worker.id,
        label: worker.firstNames + ' ' + worker.lastNames,
      });
      const field = !this.product()
        ? 'delivery-products-search'
        : this.draftRate()
          ? 'delivery-quantity'
          : 'delivery-rate';
      requestAnimationFrame(() => document.getElementById(field)?.focus());
    });
  }

  protected pickerKeydown(event: KeyboardEvent, kind: PickerKind) {
    if (event.key === 'Escape') {
      if (this.openPicker() === kind) event.preventDefault();
      this.closeOptions();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.openOptions(kind);
      const last = this.options().length - 1;
      if (last < 0) return;
      const current = this.activeOption();
      const next =
        event.key === 'ArrowDown'
          ? Math.min(last, current + 1)
          : current < 0
            ? last
            : Math.max(0, current - 1);
      this.activeOption.set(next);
      document
        .getElementById('delivery-' + kind + '-option-' + next)
        ?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && this.openPicker() === kind) {
      event.preventDefault();
      const choice = this.options()[this.activeOption()];
      if (choice) this.selectOption(kind, choice);
    }
  }

  private resetRate() {
    const product = this.product();
    const rate = product?.suggestedPricePerKg ?? product?.latestPricePerKg;
    this.draftRate.set(rate ? this.decimal(rate) : '');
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
    body.productionDate = (this.admin() && this.draftDate()) || this.today();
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
        this.workerQuery.set('');
        for (const field of clear) field.value = '';
        this.draftQuantity.set('');
        this.draftDate.set('');
        this.resetRate();
        requestAnimationFrame(() =>
          document.getElementById('delivery-workers-search')?.focus(),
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

  private deliveryFields(form: HTMLFormElement) {
    const data = Object.fromEntries(new FormData(form));
    for (const key of ['quantity', 'appliedRate'])
      data[key] = String(data[key]).trim().replace(',', '.');
    return data;
  }
}
