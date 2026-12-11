import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

try {
  process.loadEnvFile(new URL('../../../.env', import.meta.url));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const app = await NestFactory.create(AppModule);
app.setGlobalPrefix('api/v1');
const production = process.env.NODE_ENV === 'production';
if (
  production &&
  (!process.env.AUTH_ORIGIN ||
    Buffer.byteLength(process.env.AUTH_JWT_SECRET ?? '') < 32)
) {
  throw new Error(
    'Configure AUTH_ORIGIN and AUTH_JWT_SECRET before starting production',
  );
}
app.use(helmet({ contentSecurityPolicy: production }));
app.use(
  '/api/v1/auth',
  (
    _request: unknown,
    response: import('node:http').ServerResponse,
    next: () => void,
  ) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  },
);
if (!production) {
  const description = new DocumentBuilder()
    .setTitle('Gestión agrícola')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/v1/docs', app, () =>
    SwaggerModule.createDocument(app, description),
  );
}
await app.listen(
  Number(process.env.PORT ?? 3000),
  process.env.HOST ?? '127.0.0.1',
);
