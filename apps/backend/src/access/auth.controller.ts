import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Post,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { ServerResponse } from 'node:http';
import { parseBody, parseEmail, parsePassword } from './credentials.js';
import { publicUser, SessionService } from './session.service.js';

const cookieName = 'agricultural_refresh';
const cookiePath = '/api/v1/auth';

function checkOrigin(origin?: string, csrf?: string) {
  const configured = process.env.AUTH_ORIGIN;
  const origins = configured
    ? [configured]
    : process.env.NODE_ENV === 'production'
      ? []
      : ['http://localhost:4200', 'http://127.0.0.1:4200'];
  if (!origin || !origins.includes(origin) || csrf !== '1')
    throw new ForbiddenException();
}

function readToken(cookie?: string) {
  return cookie?.match(
    /(?:^|;\s*)agricultural_refresh=([A-Za-z0-9_-]{43})(?:;|$)/,
  )?.[1];
}

function setCookie(response: ServerResponse, token = '', lifetime = 0) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${cookieName}=${token}; Path=${cookiePath}; Max-Age=${lifetime}; HttpOnly; SameSite=Strict${secure}`,
  );
}

function sendSession(
  response: ServerResponse,
  session: Awaited<ReturnType<SessionService['login']>>,
) {
  setCookie(
    response,
    session.token,
    Math.max(0, Math.ceil((session.expiresAt.getTime() - Date.now()) / 1000)),
  );
  return { accessToken: session.accessToken, user: session.user };
}

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}
  private readonly attempts = new Map<
    string,
    { count: number; expires: number }
  >();

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() data: unknown,
    @Headers('origin') origin: string,
    @Headers('x-csrf') csrf: string,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    checkOrigin(origin, csrf);
    const body = parseBody(data, ['email', 'password']);
    const email = parseEmail(body.email);
    const password = parsePassword(body.password, 1);
    this.throttle(response.socket?.remoteAddress ?? 'unknown', email);
    return sendSession(response, await this.sessions.login(email, password));
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Headers('origin') origin: string,
    @Headers('x-csrf') csrf: string,
    @Headers('cookie') cookie: string,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    checkOrigin(origin, csrf);
    const token = readToken(cookie);
    if (!token) throw new UnauthorizedException();
    return sendSession(response, await this.sessions.refresh(token));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Headers('origin') origin: string,
    @Headers('x-csrf') csrf: string,
    @Headers('cookie') cookie: string,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    checkOrigin(origin, csrf);
    const token = readToken(cookie);
    if (token) await this.sessions.logout(token);
    setCookie(response);
  }

  @Get('me')
  async me(@Headers('authorization') authorization?: string) {
    return publicUser((await this.sessions.authenticate(authorization)).user);
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @Headers('authorization') authorization: string,
    @Body() data: unknown,
    @Res({ passthrough: true }) response: ServerResponse,
  ) {
    const session = await this.sessions.authenticate(authorization);
    const body = parseBody(data, ['currentPassword', 'newPassword']);
    const current = parsePassword(body.currentPassword, 1);
    const replacement = parsePassword(body.newPassword);
    if (current === replacement)
      throw new BadRequestException('Ingresa una contraseña diferente');
    await this.sessions.changePassword(session, current, replacement);
    setCookie(response);
  }

  private throttle(address: string, email: string) {
    const now = Date.now();
    for (const [key, attempt] of this.attempts)
      if (attempt.expires <= now) this.attempts.delete(key);
    for (const [key, limit] of [
      [`ip:${address}`, 40],
      [`account:${email}`, 8],
    ] as const) {
      const attempt = this.attempts.get(key) ?? {
        count: 0,
        expires: now + 10 * 60_000,
      };
      if (attempt.count >= limit)
        throw new HttpException('Demasiados intentos. Intenta más tarde.', 429);
      attempt.count += 1;
      this.attempts.set(key, attempt);
    }
  }
}
