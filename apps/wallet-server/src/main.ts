import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.ts';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  await app.listen(
    Number(process.env.PORT ?? 3000),
    process.env.HOST ?? '127.0.0.1',
  );
}
await bootstrap();
