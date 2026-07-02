import { Injectable, OnModuleDestroy, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private readonly memory = new Map<string, { value: string; expiresAt: number | null }>();

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>("redis.url");
    if (url) {
      try {
        this.client = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
        this.client.on("error", (e) => this.logger.warn("Redis error (fallback to memory): " + e.message));
        this.client.on("connect", () => this.logger.log("Connected to Redis"));
      } catch {
        this.logger.warn("Redis init failed; using in-memory fallback");
        this.client = null;
      }
    } else {
      this.logger.warn("REDIS_URL not set; using in-memory fallback (set it on the VPS)");
    }
  }

  private isReady(): boolean {
    return !!this.client && this.client.status === "ready";
  }

  async get(key: string): Promise<string | null> {
    if (this.isReady()) return this.client!.get(key);
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      this.memory.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.isReady()) {
      if (ttlSeconds) await this.client!.set(key, value, "EX", ttlSeconds);
      else await this.client!.set(key, value);
      return;
    }
    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds*1000 : null;
    this.memory.set(key, { value, expiresAt });
  }

  async del(key: string): Promise<void> {
    if (this.isReady()) {
      await this.client!.del(key);
      return;
    }
    this.memory.delete(key);
  }

  async incrWithTtl(key: string, ttlSeconds: number): Promise<number> {
    if (this.isReady()) {
      const count = await this.client!.incr(key);
      if (count === 1) await this.client!.expire(key, ttlSeconds);
      return count;
    }
    const entry = this.memory.get(key);
    const now = Date.now();
    if (!entry || (entry.expiresAt && entry.expiresAt < now)) {
      this.memory.set(key, { value: "1", expiresAt: now + ttlSeconds*1000 });
      return 1;
    }
    const next = parseInt(entry.value, 10) + 1;
    entry.value = String(next);
    return next;
  }

  async onModuleDestroy() {
    if (this.client) await this.client.quit().catch(() => undefined);
  }
}