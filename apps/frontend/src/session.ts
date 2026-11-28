export type Role = 'ADMIN' | 'SUPERVISOR' | 'CONSULTA';
export type User = { id: string; email: string; role: Role; active: boolean };
type Session = { accessToken: string; user: User };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class SessionApi {
  private accessToken?: string;
  private renewing?: Promise<User | null>;

  private request(
    path: string,
    method = 'GET',
    body?: unknown,
    idempotencyKey?: string,
  ) {
    const headers = new Headers();
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    if (method !== 'GET') headers.set('X-CSRF', '1');
    if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);
    if (this.accessToken)
      headers.set('Authorization', 'Bearer ' + this.accessToken);
    return fetch('/api/v1/' + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  private async read<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      const message =
        response.status === 401
          ? 'La sesión terminó o los datos de acceso son incorrectos.'
          : response.status === 403
            ? 'Tu cuenta no tiene permiso para esta acción.'
            : response.status < 500 && typeof error?.message === 'string'
              ? error.message
              : 'No se pudo completar la solicitud. Intenta nuevamente.';
      throw new ApiError(message, response.status);
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  private async save(response: Response) {
    const session = await this.read<Session>(response);
    this.accessToken = session.accessToken;
    return session.user;
  }

  private withSessionLock<T>(action: () => Promise<T>) {
    return navigator.locks
      ? navigator.locks.request('agricultural-session', action)
      : action();
  }

  login(email: string, password: string) {
    return this.withSessionLock(async () =>
      this.save(await this.request('auth/login', 'POST', { email, password })),
    );
  }

  refresh() {
    return (this.renewing ??= this.withSessionLock(async () => {
      const response = await this.request('auth/refresh', 'POST');
      if (response.status === 401) {
        this.accessToken = undefined;
        return null;
      }
      return this.save(response);
    }).finally(() => {
      this.renewing = undefined;
    }));
  }

  async logout() {
    await this.withSessionLock(async () =>
      this.read(await this.request('auth/logout', 'POST')),
    );
    this.accessToken = undefined;
  }

  async call<T>(
    path: string,
    method = 'GET',
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<T> {
    let response = await this.request(path, method, body, idempotencyKey);
    if (response.status === 401 && (await this.refresh()))
      response = await this.request(path, method, body, idempotencyKey);
    if (
      response.status === 401 ||
      (response.ok && path === 'auth/change-password')
    )
      this.accessToken = undefined;
    return this.read<T>(response);
  }

  get authenticated() {
    return Boolean(this.accessToken);
  }
}
