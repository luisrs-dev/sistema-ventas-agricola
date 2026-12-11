import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { SessionApi, type Role, type User } from './session';
import { Catalog } from './catalog';
import { Production } from './production';
import { PaymentsPage } from './payments-page';

type View =
  'users' | 'account' | 'workers' | 'products' | 'deliveries' | 'payments';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  imports: [Catalog, Production, PaymentsPage, NgTemplateOutlet],
})
class App {
  protected readonly user = signal<User | null>(null);
  protected readonly busy = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly view = signal<View>('deliveries');
  protected readonly users = signal<User[]>([]);
  protected readonly page = signal(1);
  protected readonly total = signal(0);
  protected readonly roles: Role[] = ['ADMIN', 'SUPERVISOR', 'CONSULTA'];
  protected readonly roleLabels: Record<Role, string> = {
    ADMIN: 'Administración',
    SUPERVISOR: 'Supervisión',
    CONSULTA: 'Consulta',
  };
  protected readonly api = new SessionApi();
  protected readonly mobileMenu =
    viewChild<ElementRef<HTMLDialogElement>>('mobileMenu');

  constructor() {
    void this.run(async () => this.openSession(await this.api.refresh()));
  }

  private openSession(user: User | null) {
    this.view.set(user?.role === 'CONSULTA' ? 'account' : 'deliveries');
    this.user.set(user);
  }

  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await action();
    } catch (error) {
      if (!this.api.authenticated) this.user.set(null);
      this.error.set(
        error instanceof Error
          ? error.message
          : 'No se pudo completar la solicitud.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected login(
    event: SubmitEvent,
    email: string,
    password: HTMLInputElement,
  ) {
    event.preventDefault();
    if (this.busy()) return;
    const value = password.value;
    password.value = '';
    void this.run(async () => {
      this.openSession(await this.api.login(email, value));
    });
  }

  protected logout() {
    this.mobileMenu()?.nativeElement.close();
    void this.run(async () => {
      await this.api.logout();
      this.user.set(null);
      this.users.set([]);
    });
  }

  protected navigate(view: View) {
    this.mobileMenu()?.nativeElement.close();
    this.view.set(view);
    this.error.set('');
    this.notice.set('');
    if (view === 'users') this.loadPage(1);
  }

  protected closeMenuOnDesktop() {
    if (!window.matchMedia('(max-width: 48rem)').matches) {
      this.mobileMenu()?.nativeElement.close();
    }
  }

  protected expireSession() {
    this.user.set(null);
    this.users.set([]);
    this.error.set('Tu sesión terminó. Ingresa nuevamente.');
  }

  private async list(page: number) {
    const result = await this.api.call<{ items: User[]; totalCount: number }>(
      'users?page=' + page,
    );
    this.page.set(page);
    this.total.set(result.totalCount);
    this.users.set(result.items);
  }

  protected loadPage(page: number) {
    void this.run(() => this.list(page));
  }

  protected create(
    event: SubmitEvent,
    form: HTMLFormElement,
    email: string,
    password: string,
    role: string,
  ) {
    event.preventDefault();
    if (this.busy()) return;
    void this.run(async () => {
      await this.api.call<User>('users', 'POST', { email, password, role });
      form.reset();
      await this.list(Math.ceil((this.total() + 1) / 25));
      this.notice.set('Cuenta creada.');
    });
  }

  protected update(id: string, role: string, active: boolean) {
    void this.run(async () => {
      const updated = await this.api.call<User>('users/' + id, 'PATCH', {
        role,
        active,
      });
      this.users.update((users) =>
        users.map((user) => (user.id === id ? updated : user)),
      );
      this.notice.set('Cuenta actualizada.');
    });
  }

  protected changePassword(
    event: SubmitEvent,
    current: string,
    replacement: string,
    confirmation: string,
  ) {
    event.preventDefault();
    if (this.busy()) return;
    void this.run(async () => {
      if (replacement !== confirmation)
        throw new Error('Las contraseñas nuevas no coinciden.');
      await this.api.call('auth/change-password', 'POST', {
        currentPassword: current,
        newPassword: replacement,
      });
      this.user.set(null);
      this.users.set([]);
      this.notice.set('Contraseña actualizada. Ingresa nuevamente.');
    });
  }
}

bootstrapApplication(App).catch(console.error);
