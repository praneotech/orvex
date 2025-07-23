import dropboxService from './dropboxService';
import googleDriveService from './googleDriveService';
import cloudflareR2Service from './cloudflareR2Service';

enum StorageProvider {
  DROPBOX = 'DROPBOX',
  GOOGLE_DRIVE = 'GOOGLE_DRIVE',
  CLOUDFLARE_R2 = 'CLOUDFLARE_R2'
}

interface UploadResponse {
  success: boolean;
  path?: string;
  error?: string;
  metadata?: {
    size: number;
    mimeType?: string;
    [key: string]: any;
  };
}

interface FileMetadata {
  id: string;
  name: string;
  size: number;
  mimeType?: string;
  [key: string]: any;
}

class StorageService {
  public async createFolder(provider: StorageProvider, folderPath: string): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      switch (provider) {
        case StorageProvider.DROPBOX:
          return await dropboxService.createFolder(folderPath);
        case StorageProvider.GOOGLE_DRIVE:
          return await googleDriveService.createFolder(folderPath);
        case StorageProvider.CLOUDFLARE_R2:
          return await cloudflareR2Service.createFolder(folderPath);
        default:
          throw new Error(`Unsupported storage provider: ${provider}`);
      }
    } catch (error: any) {
      console.error(`Failed to create folder in ${provider}:`, error);
      return { success: false, error: `Failed to create folder in ${provider}` };
    }
  }

  public async uploadFile(
    provider: StorageProvider, 
    filePath: string, 
    fileContent: Buffer, 
    mimeType?: string
  ): Promise<UploadResponse> {
    try {
      switch (provider) {
        case StorageProvider.DROPBOX:
          return await dropboxService.uploadFile(filePath, fileContent);
        case StorageProvider.GOOGLE_DRIVE:
          return await googleDriveService.uploadFile(filePath, fileContent, mimeType);
        case StorageProvider.CLOUDFLARE_R2:
          return await cloudflareR2Service.uploadFile(filePath, fileContent, mimeType);
        default:
          throw new Error(`Unsupported storage provider: ${provider}`);
      }
    } catch (error: any) {
      console.error(`Failed to upload file to ${provider}:`, error);
      return { success: false, error: `Failed to upload file to ${provider}` };
    }
  }

  public async getUrl(provider: StorageProvider, fileId: string): Promise<{ success: boolean; error?: string; link?: string; metadata?: FileMetadata }> {
    try {
      switch (provider) {
        case StorageProvider.DROPBOX:
          return await dropboxService.getUrl(fileId);
        case StorageProvider.GOOGLE_DRIVE:
          return await googleDriveService.getUrl(fileId);
        case StorageProvider.CLOUDFLARE_R2:
          return await cloudflareR2Service.getUrl(fileId);
        default:
          throw new Error(`Unsupported storage provider: ${provider}`);
      }
    } catch (error: any) {
      console.error(`Failed to get file URL from ${provider}:`, error);
      return { success: false, error: `Failed to get file URL from ${provider}` };
    }
  }

  public async deleteFile(provider: StorageProvider, fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    try {
      switch (provider) {
        case StorageProvider.DROPBOX:
          return await dropboxService.deleteFile(fileId);
        case StorageProvider.GOOGLE_DRIVE:
          return await googleDriveService.deleteFile(fileId);
        case StorageProvider.CLOUDFLARE_R2:
          return await cloudflareR2Service.deleteFile(fileId);
        default:
          throw new Error(`Unsupported storage provider: ${provider}`);
      }
    } catch (error: any) {
      console.error(`Failed to delete file from ${provider}:`, error);
      return { success: false, error: `Failed to delete file from ${provider}` };
    }
  }

  public async getFileMetadata(provider: StorageProvider, fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    try {
      switch (provider) {
        case StorageProvider.DROPBOX:
          // Dropbox service doesn't have a separate getFileMetadata method
          // We can get metadata from the getUrl method
          const urlResponse = await dropboxService.getUrl(fileId);
          if (urlResponse.success && urlResponse.metadata) {
            return { success: true, metadata: urlResponse.metadata };
          }
          return { success: false, error: 'Failed to get file metadata' };
        case StorageProvider.GOOGLE_DRIVE:
          return await googleDriveService.getFileMetadata(fileId);
        case StorageProvider.CLOUDFLARE_R2:
          return await cloudflareR2Service.getFileMetadata(fileId);
        default:
          throw new Error(`Unsupported storage provider: ${provider}`);
      }
    } catch (error: any) {
      console.error(`Failed to get file metadata from ${provider}:`, error);
      return { success: false, error: `Failed to get file metadata from ${provider}` };
    }
  }

  public isProviderSupported(provider: StorageProvider): boolean {
    return Object.values(StorageProvider).includes(provider);
  }

  public getSupportedProviders(): StorageProvider[] {
    return Object.values(StorageProvider);
  }
}

export default new StorageService(); 