// Common interfaces for all storage providers
export interface FileMetadata {
  id: string;
  name: string;
  size: number;
  mimeType?: string;
  path?: string;
  [key: string]: any;
}

export interface UploadResponse {
  success: boolean;
  path?: string;
  error?: string;
  metadata?: {
    size: number;
    mimeType?: string;
    [key: string]: any;
  };
}

export interface FileUrlResponse {
  success: boolean;
  error?: string;
  link?: string;
  metadata?: FileMetadata;
}

export interface DeleteResponse {
  success: boolean;
  error?: string;
  metadata?: FileMetadata;
}

export interface DownloadResponse {
  success: boolean;
  data?: Buffer;
  error?: string;
}

export interface ListFilesResponse {
  success: boolean;
  files?: string[];
  error?: string;
}

// Base interface that all storage providers must implement
export interface IStorageProvider {
  // Core operations
  createFolder(folderPath: string): Promise<{ success: boolean; path?: string; error?: string }>;
  uploadFile(filePath: string, fileContent: Buffer, mimeType?: string): Promise<UploadResponse>;
  getUrl(fileId: string): Promise<FileUrlResponse>;
  deleteFile(fileId: string): Promise<DeleteResponse>;
  getFileMetadata(fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }>;
  downloadFile(fileId: string): Promise<DownloadResponse>;
  listFiles(folderPath: string): Promise<ListFilesResponse>;
  
  // Provider-specific information
  getProviderName(): string;
  isAvailable(): boolean;
}

// Abstract base class with common functionality
export abstract class BaseStorageProvider implements IStorageProvider {
  abstract getProviderName(): string;
  abstract isAvailable(): boolean;
  
  abstract createFolder(folderPath: string): Promise<{ success: boolean; path?: string; error?: string }>;
  abstract uploadFile(filePath: string, fileContent: Buffer, mimeType?: string): Promise<UploadResponse>;
  abstract getUrl(fileId: string): Promise<FileUrlResponse>;
  abstract deleteFile(fileId: string): Promise<DeleteResponse>;
  abstract getFileMetadata(fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }>;
  abstract downloadFile(fileId: string): Promise<DownloadResponse>;
  abstract listFiles(folderPath: string): Promise<ListFilesResponse>;

  // Common utility methods
  protected validatePath(path: string): boolean {
    return Boolean(path && typeof path === 'string' && path.trim().length > 0);
  }

  protected validateFileContent(content: Buffer): boolean {
    return Boolean(content && Buffer.isBuffer(content) && content.length > 0);
  }

  protected sanitizePath(path: string): string {
    return path.replace(/\/+/g, '/').replace(/\/$/, '');
  }

  protected getFileNameFromPath(path: string): string {
    return path.split('/').pop() || path;
  }
} 