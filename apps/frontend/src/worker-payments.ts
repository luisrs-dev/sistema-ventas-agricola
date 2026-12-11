import { Component, OnInit, input, signal } from '@angular/core';
import { ApiError, type SessionApi } from './session';

type Delivery = {
  productionId: string;
  productName: string;
  productionDate: string;
  quantity: string;
  appliedRate: string;
  generatedAmount: string;
};
type Balance = { total: string; revision: string; items: Delivery[] };
type Payment = {
  id: string;
  folio: string;
  paidOn: string;
  amountPaid: string;
  method: 'CASH' | 'TRANSFER' | 'OTHER';
};
type Detail = Payment & {
  items: Delivery[];
  receipt: { workerName: string; businessName: string };
};
type Confirmation = {
  key: string;
  revision: string;
  paidOn: string;
  method: string;
};

@Component({
  selector: 'app-worker-payments',
  templateUrl: './worker-payments.html',
})
export class WorkerPayments implements OnInit {
  readonly workerId = input.required<string>();
  readonly api = input.required<SessionApi>();
  protected readonly balance = signal<Balance | null>(null);
  protected readonly section = signal<'pending' | 'history'>('pending');
  protected readonly history = signal<Payment[]>([]);
  protected readonly paymentCount = signal(0);
  protected readonly page = signal(1);
  protected readonly detail = signal<Detail | null>(null);
  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly pending = signal<Confirmation | null>(null);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly methods = {
    CASH: 'Efectivo',
    TRANSFER: 'Transferencia',
    OTHER: 'Otro',
  };
  protected readonly today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago',
  }).format(new Date());
  private readonly currency = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
  });

  ngOnInit() {
    this.refresh();
  }

  private path() {
    return 'workers/' + this.workerId();
  }

  protected amount(value: string) {
    return this.currency.format(BigInt(value));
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
      this.error.set(
        this.pending()
          ? 'No se pudo confirmar el registro. Reintenta el mismo pago.'
          : error instanceof Error
            ? error.message
            : 'No se pudo completar la solicitud.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  private async loadHistory(page: number) {
    const result = await this.api().call<{
      items: Payment[];
      totalCount: number;
    }>(this.path() + '/payments?page=' + page);
    this.history.set(result.items);
    this.paymentCount.set(result.totalCount);
    this.page.set(page);
  }

  private async load() {
    await Promise.all([
      this.api()
        .call<Balance>(this.path() + '/balance')
        .then((balance) => this.balance.set(balance)),
      this.loadHistory(1),
    ]);
  }

  protected refresh() {
    this.confirming.set(false);
    void this.run(() => this.load());
  }

  protected showHistory(page: number) {
    void this.run(() => this.loadHistory(page));
  }
  protected showDetail(id: string) {
    void this.run(async () =>
      this.detail.set(await this.api().call<Detail>('payments/' + id)),
    );
  }

  protected confirm(event: SubmitEvent, paidOn: string, method: string) {
    event.preventDefault();
    const balance = this.balance();
    if (!balance?.items.length || this.pending() || this.busy()) return;
    this.pending.set({
      key: crypto.randomUUID(),
      revision: balance.revision,
      paidOn,
      method,
    });
    this.retry();
  }

  protected retry() {
    const pending = this.pending();
    if (!pending) return;
    void this.run(async () => {
      const { key, ...body } = pending;
      try {
        const payment = await this.api().call<Payment>(
          this.path() + '/payments',
          'POST',
          body,
          key,
        );
        this.pending.set(null);
        this.confirming.set(false);
        this.balance.set(null);
        this.notice.set('Pago registrado · ' + this.amount(payment.amountPaid));
        await this.load();
      } catch (error) {
        if (error instanceof ApiError && error.status < 500) {
          this.pending.set(null);
          if (error.status === 409) {
            this.confirming.set(false);
            this.balance.set(null);
            await this.load();
          }
        }
        throw error;
      }
    });
  }
}
