import { ForbiddenException, Injectable, Inject } from '@nestjs/common';
import { SessionService } from '../access/session.service.js';

@Injectable()
export class CatalogAccess {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  async requireOperator(authorization: string, adminOnly = false) {
    const { user } = await this.sessions.authenticate(authorization);
    if (user.role === 'ADMIN' || (!adminOnly && user.role === 'SUPERVISOR'))
      return;
    throw new ForbiddenException();
  }
}
