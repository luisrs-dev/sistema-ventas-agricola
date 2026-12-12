import { Component, OnInit, input, output, signal } from '@angular/core';
import type { SessionApi } from './session';
import { WorkerQr } from './worker-qr';

type Category = 'FRUIT' | 'VEGETABLE' | 'OTHER';
type WorkerSummary = {
  id: string;
  active: boolean;
  firstNames: string;
  lastNames: string;
  joinedOn: string;
};
type Worker = WorkerSummary & {
  rut: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
};
type Product = {
  id: string;
  active: boolean;
  name: string;
  category: Category;
  description: string | null;
  latestPricePerKg: string | null;
  suggestedPricePerKg: string | null;
};
type Item = WorkerSummary | Product;

@Component({
  selector: 'app-catalog',
  templateUrl: './catalog.html',
  imports: [WorkerQr],
})
export class Catalog implements OnInit {
  readonly kind = input.required<'workers' | 'products'>();
  readonly api = input.required<SessionApi>();
  readonly canEdit = input.required<boolean>();
  readonly sessionEnded = output<void>();
  protected readonly items = signal<Item[]>([]);
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly selection = signal<Worker | Product | 'new' | null>(null);
  protected readonly categories = [
    { value: 'FRUIT', label: 'Fruta' },
    { value: 'VEGETABLE', label: 'Verdura' },
    { value: 'OTHER', label: 'Otro' },
  ];
  protected readonly today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago',
  }).format(new Date());
  private search = '';
  private status = 'active';

  ngOnInit() {
    if (this.kind() === 'products') this.status = 'all';
    this.load(1);
  }

  protected priceLabel(price: string | null) {
    if (price === null) return 'Sin precio registrado';
    const [whole, fraction] = price.split('.');
    const pesos = new Intl.NumberFormat('es-CL').format(BigInt(whole));
    return '$' + pesos + (fraction === '00' ? '' : ',' + fraction) + ' por kg';
  }

  protected worker() {
    const item = this.selection();
    return item && typeof item === 'object' && 'firstNames' in item
      ? item
      : null;
  }

  protected product() {
    const item = this.selection();
    return item && typeof item === 'object' && 'name' in item ? item : null;
  }

  protected title(item: Item) {
    return 'name' in item ? item.name : item.firstNames + ' ' + item.lastNames;
  }

  protected categoryLabel(category: Category) {
    return this.categories.find((option) => option.value === category)?.label;
  }

  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await action();
    } catch (error) {
      if (!this.api().authenticated) this.sessionEnded.emit();
      this.error.set(
        error instanceof Error
          ? error.message
          : 'No se pudo completar la solicitud.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  private async list(page: number) {
    const params = new URLSearchParams({
      page: String(page),
      q: this.search,
      status: this.status,
    });
    const result = await this.api().call<{ items: Item[]; totalCount: number }>(
      this.kind() + '?' + params,
    );
    if (page > 1 && !result.items.length) {
      await this.list(Math.max(1, Math.ceil(result.totalCount / 25)));
      return;
    }
    this.items.set(result.items);
    this.page.set(page);
    this.total.set(result.totalCount);
  }

  protected load(page: number) {
    void this.run(() => this.list(page));
  }

  protected filter(event: SubmitEvent, query: string, status: string) {
    event.preventDefault();
    this.search = query.trim();
    this.status = status;
    this.load(1);
  }

  protected open(item: Item) {
    if ('name' in item) {
      this.selection.set(item);
      return;
    }
    void this.run(async () =>
      this.selection.set(await this.api().call<Worker>('workers/' + item.id)),
    );
  }

  protected save(event: SubmitEvent, form: HTMLFormElement) {
    event.preventDefault();
    if (!this.canEdit()) return;
    const selected = this.selection();
    if (!selected) return;
    const body = Object.fromEntries(new FormData(form));
    const price = body['suggestedPricePerKg'];
    const payload =
      typeof price === 'string'
        ? {
            ...body,
            suggestedPricePerKg: price.trim().replace(',', '.') || null,
          }
        : body;
    void this.run(async () => {
      if (selected === 'new') {
        await this.api().call(this.kind(), 'POST', payload);
      } else {
        await this.api().call(
          this.kind() + '/' + selected.id,
          'PATCH',
          payload,
        );
      }
      this.selection.set(null);
      this.notice.set('Registro guardado.');
      await this.list(this.page());
    });
  }

  protected toggle(item: Worker | Product) {
    if (!this.canEdit()) return;
    void this.run(async () => {
      await this.api().call(this.kind() + '/' + item.id, 'PATCH', {
        active: !item.active,
      });
      this.selection.set(null);
      this.notice.set(
        item.active ? 'Registro desactivado.' : 'Registro reactivado.',
      );
      await this.list(this.page());
    });
  }
}
