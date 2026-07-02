import { NestFactory } from "@nestjs/core";
import { ValidationPipe, Logger } from "@nestjs/common";
import { NestExpressApplication } from "@nestjs/platform-express";
import { ConfigService } from "@nestjs/config";
import helmet from "helmet";
import { join } from "path";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/filters/http-exception.filter";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  const config = app.get(ConfigService);
  const logger = new Logger("Bootstrap");

  app.use(helmet({ crossOriginResourcePolicy: false }));

  const origins = config.get<string[]>("corsOrigins") || [];
  app.enableCors({ origin: origins.length > 0 ? origins : true, credentials: true });

  app.setGlobalPrefix("api", { exclude: ["/"] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());

  app.useStaticAssets(join(process.cwd(), "uploads"), { prefix: "/uploads/" });

  const port = config.get<number>("port") || 4000;
  await app.listen(port, "0.0.0.0");
  logger.log("Rafeek API running on port " + port);
}

bootstrap();