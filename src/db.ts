import { PrismaClient } from '@prisma/client';

class PrismaSingleton {
  private static instance: PrismaClient;
  private static isInitialized = false;

  private constructor() {}

  public static getInstance(): PrismaClient {
    if (!PrismaSingleton.instance) {
      PrismaSingleton.instance = new PrismaClient({
        log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
        datasources: {
          db: {
            url: process.env.DATABASE_URL
          }
        }
      });
    }

    if (!PrismaSingleton.isInitialized) {
      PrismaSingleton.instance.$connect()
        .then(() => {
          console.log('✅ Database connection successful');
          PrismaSingleton.isInitialized = true;
        })
        .catch((error: any) => {
          console.error('❌ Database connection failed:', error);
          process.exit(1);
        });
    }

    return PrismaSingleton.instance;
  }
}

// Export a single instance
const prisma = PrismaSingleton.getInstance();

export default prisma;
