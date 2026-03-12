import { StorageProvider } from '@prisma/client';

import { IStorageProvider } from '../types/storageTypes';

// Storage service factory and manager
class StorageFactory {
  private providers: Map<StorageProvider, IStorageProvider> = new Map();
  private initialized = false;

  constructor() {
    this.initializeProviders();
  }

  private async initializeProviders(): Promise<void> {
    try {
      // Dynamically import providers to avoid circular dependencies
      
      // Initialize Cloudflare R2
      if (this.isProviderConfigured('CLOUDFLARE_R2')) {
        try {
          const { default: CloudflareR2Service } = await import('./cloudflareR2Service');
          this.providers.set(StorageProvider.CLOUDFLARE_R2, CloudflareR2Service);
        } catch (error) {
          console.error('Failed to load Cloudflare R2 service:', error);
        }
      }

      // Initialize Dropbox (DISABLED - Using Cloudflare R2 only)
      // if (this.isProviderConfigured('DROPBOX')) {
      //   try {
      //     const { default: DropboxService } = await import('./dropboxService');
      //     this.providers.set(StorageProvider.DROPBOX, DropboxService);
      //   } catch (error) {
      //     console.error('Failed to load Dropbox service:', error);
      //   }
      // }

      // Initialize Google Drive (DISABLED - Using Cloudflare R2 only)
      // if (this.isProviderConfigured('GOOGLE_DRIVE')) {
      //   try {
      //     const { default: GoogleDriveService } = await import('./googleDriveService');
      //     this.providers.set(StorageProvider.GOOGLE_DRIVE, GoogleDriveService);
      //   } catch (error) {
      //     console.error('Failed to load Google Drive service:', error);
      //   }
      // }

      this.initialized = true;
    } catch (error) {
      console.error('Failed to initialize storage providers:', error);
    }
  }

  private isProviderConfigured(provider: string): boolean {
    switch (provider) {
      case 'CLOUDFLARE_R2':
        return !!(process.env.CLOUDFLARE_ACCOUNT_ID && 
                 process.env.CLOUDFLARE_R2_ACCESS_KEY_ID && 
                 process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY && 
                 process.env.CLOUDFLARE_R2_BUCKET_NAME);
      case 'DROPBOX':
        // DISABLED - Using Cloudflare R2 only
        return false;
        // return !!(process.env.DROPBOX_REFRESH_TOKEN && 
        //          process.env.DROPBOX_APP_KEY && 
        //          process.env.DROPBOX_APP_SECRET);
      case 'GOOGLE_DRIVE':
        // DISABLED - Using Cloudflare R2 only
        return false;
        // return !!(process.env.GOOGLE_CLIENT_ID && 
        //          process.env.GOOGLE_CLIENT_SECRET && 
        //          process.env.GOOGLE_REFRESH_TOKEN);
      default:
        return false;
    }
  }

  /**
   * Get a specific storage provider
   */
  public async getProvider(provider: StorageProvider): Promise<IStorageProvider | null> {
    if (!this.initialized) {
      await this.initializeProviders();
    }
    return this.providers.get(provider) || null;
  }

  /**
   * Get all available providers
   */
  public async getAvailableProviders(): Promise<StorageProvider[]> {
    if (!this.initialized) {
      await this.initializeProviders();
    }
    return Array.from(this.providers.keys());
  }

  /**
   * Get all supported providers (configured or not)
   */
  public getSupportedProviders(): StorageProvider[] {
    return Object.values(StorageProvider);
  }

  /**
   * Check if a provider is available
   */
  public async isProviderAvailable(provider: StorageProvider): Promise<boolean> {
    const providerInstance = await this.getProvider(provider);
    return providerInstance ? providerInstance.isAvailable() : false;
  }

  /**
   * Get provider status information
   */
  public async getProviderStatus(): Promise<Array<{ provider: StorageProvider; available: boolean; configured: boolean }>> {
    const status = [];
    
    for (const provider of this.getSupportedProviders()) {
      const configured = this.isProviderConfigured(provider);
      const available = await this.isProviderAvailable(provider);
      
      status.push({
        provider,
        available,
        configured
      });
    }
    
    return status;
  }
}

export default new StorageFactory(); 