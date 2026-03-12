import { StorageProvider } from '@prisma/client';

import { IStorageProvider, UploadResponse, FileUrlResponse, DeleteResponse, FileMetadata, DownloadResponse, ListFilesResponse } from '../types/storageTypes';

import storageFactory from './storageFactory';

// Storage service wrapper that uses the factory
class StorageService {
  /**
   * Get a specific storage provider
   */
  public async getProvider(provider: StorageProvider): Promise<IStorageProvider | null> {
    return await storageFactory.getProvider(provider);
  }

  /**
   * Get all available providers
   */
  public async getAvailableProviders(): Promise<StorageProvider[]> {
    return await storageFactory.getAvailableProviders();
  }

  /**
   * Get all supported providers (configured or not)
   */
  public getSupportedProviders(): StorageProvider[] {
    return storageFactory.getSupportedProviders();
  }

  /**
   * Check if a provider is available
   */
  public async isProviderAvailable(provider: StorageProvider): Promise<boolean> {
    return await storageFactory.isProviderAvailable(provider);
  }

  /**
   * Get provider status information
   */
  public async getProviderStatus(): Promise<Array<{ provider: StorageProvider; available: boolean; configured: boolean }>> {
    return await storageFactory.getProviderStatus();
  }

  /**
   * Create folder in specific provider
   */
  public async createFolder(provider: StorageProvider, folderPath: string): Promise<{ success: boolean; path?: string; error?: string }> {
    const providerInstance = await this.getProvider(provider);
    if (!providerInstance) {
      return { success: false, error: `Provider ${provider} not available` };
    }
    
    return providerInstance.createFolder(folderPath);
  }

  /**
   * Upload file to specific provider
   */
  public async uploadFile(provider: StorageProvider, filePath: string, fileContent: Buffer, mimeType?: string): Promise<UploadResponse> {
    const providerInstance = await this.getProvider(provider);
    if (!providerInstance) {
      return { success: false, error: `Provider ${provider} not available` };
    }
    
    return providerInstance.uploadFile(filePath, fileContent, mimeType);
  }

  /**
   * Get file URL from specific provider
   */
  public async getUrl(provider: StorageProvider, fileId: string): Promise<FileUrlResponse> {
    const providerInstance = await this.getProvider(provider);
    if (!providerInstance) {
      return { success: false, error: `Provider ${provider} not available` };
    }
    
    return providerInstance.getUrl(fileId);
  }

  /**
   * Delete file from specific provider
   */
  public async deleteFile(provider: StorageProvider, fileId: string): Promise<DeleteResponse> {
    const providerInstance = await this.getProvider(provider);
    if (!providerInstance) {
      return { success: false, error: `Provider ${provider} not available` };
    }
    
    return providerInstance.deleteFile(fileId);
  }

  /**
   * Get file metadata from specific provider
   */
  public async getFileMetadata(provider: StorageProvider, fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    const providerInstance = await this.getProvider(provider);
    if (!providerInstance) {
      return { success: false, error: `Provider ${provider} not available` };
    }
    
    return providerInstance.getFileMetadata(fileId);
  }

  /**
   * Download file from specific provider
   */
  public async downloadFile(provider: StorageProvider, fileId: string): Promise<DownloadResponse> {
    const providerInstance = await this.getProvider(provider);
    if (!providerInstance) {
      return { success: false, error: `Provider ${provider} not available` };
    }
    
    return providerInstance.downloadFile(fileId);
  }

  /**
   * List files in folder from specific provider
   */
  public async listFiles(provider: StorageProvider, folderPath: string): Promise<ListFilesResponse> {
    const providerInstance = await this.getProvider(provider);
    if (!providerInstance) {
      return { success: false, error: `Provider ${provider} not available` };
    }
    
    return providerInstance.listFiles(folderPath);
  }
}

// Export singleton instance
export default new StorageService(); 