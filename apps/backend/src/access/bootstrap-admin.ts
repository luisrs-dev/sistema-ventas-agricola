import { parseEmail, parsePassword, hashPassword } from './credentials.js';
import { getDatabase } from './database.js';

try {
  process.loadEnvFile(new URL('../../../../.env', import.meta.url));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
const db = getDatabase();
try {
  const email = parseEmail(process.env.BOOTSTRAP_ADMIN_EMAIL);
  const password = parsePassword(process.env.BOOTSTRAP_ADMIN_PASSWORD);
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.systemCheck.upsert({
      where: { id: 'admin-bootstrap' },
      create: { id: 'admin-bootstrap' },
      update: {},
    });
    await tx.$queryRaw`SELECT id FROM system_checks WHERE id = 'admin-bootstrap' FOR UPDATE`;
    if (await tx.user.count())
      throw new Error(
        'Ya existe una cuenta. Usa la administración de usuarios.',
      );
    await tx.user.create({ data: { email, passwordHash, role: 'ADMIN' } });
  });
  console.log('Administrador inicial creado.');
} catch (error) {
  console.error(
    error instanceof Error && error.message.startsWith('Ya existe')
      ? error.message
      : 'Verifica la conexión, el correo y la contraseña de al menos 12 caracteres.',
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
