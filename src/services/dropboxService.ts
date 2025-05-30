import { Dropbox } from 'dropbox';
import { files } from 'dropbox/types/dropbox_types';
import dotenv from 'dotenv';

dotenv.config();

interface Config {
  dropboxRefreshToken: string;
  dropboxAppKey: string;
  dropboxAppSecret: string;
}

interface FileMetadata {
  id: string;
  name: string;
  path_display: string;
  size: number;
  [key: string]: any;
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

class DropboxService {
  private static instance: DropboxService;
  private dropbox: Dropbox | null = null;
  private config: Config;

  private constructor() {
    try {
      const refreshToken = process.env.DROPBOX_REFRESH_TOKEN;
      const appKey = process.env.DROPBOX_APP_KEY;
      const appSecret = process.env.DROPBOX_APP_SECRET;

      if (!refreshToken) {
        throw new Error('DROPBOX_REFRESH_TOKEN is not set in environment variables');
      }
      if (!appKey) {
        throw new Error('DROPBOX_APP_KEY is not set in environment variables');
      }
      if (!appSecret) {
        throw new Error('DROPBOX_APP_SECRET is not set in environment variables');
      }

      this.config = {
        dropboxRefreshToken: refreshToken,
        dropboxAppKey: appKey,
        dropboxAppSecret: appSecret
      };
      
      this.dropbox = new Dropbox({
        refreshToken: this.config.dropboxRefreshToken,
        clientId: this.config.dropboxAppKey,
        clientSecret: this.config.dropboxAppSecret
      });
    } catch (error: any) {
      throw new Error(`Failed to initialize Dropbox service: ${error.message}`);
    }
  }

  public static getInstance(): DropboxService {
    if (!DropboxService.instance) {
      DropboxService.instance = new DropboxService();
    }
    return DropboxService.instance;
  }

  public async createFolder(folderPath: string): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      if (!this.dropbox) {
        throw new Error('Dropbox client not initialized');
      }
      const response = await this.dropbox.filesCreateFolderV2({ path: folderPath });
      return { success: true, path: response.result.metadata.path_display };
    } catch (error) {
      console.error('Failed to create folder in Dropbox:', error);
      return { success: false, error: 'Failed to create folder in Dropbox' };
    }
  }

  public async uploadFile(filePath: string, fileContent: Buffer): Promise<UploadResponse> {
    try {
      if (!this.dropbox) {
        throw new Error('Dropbox client not initialized');
      }

      if (!filePath || !fileContent) {
        throw new Error('File path and content are required');
      }

      // Ensure path starts with a forward slash
      if (!filePath.startsWith('/')) {
        filePath = '/' + filePath;
      }

      // Check if file already exists
      try {
        await this.dropbox.filesGetMetadata({ path: filePath });
        // If we get here, file exists, so we'll overwrite it
      } catch (error: any) {
        if (error.status !== 409) { // 409 means file doesn't exist, which is fine
          throw error;
        }
      }

      const response = await this.dropbox.filesUpload({
        path: filePath,
        contents: fileContent,
        mode: { '.tag': 'overwrite' },
        mute: true // Don't notify on overwrite
      });

      // Get file metadata
      const metadata = await this.dropbox.filesGetMetadata({
        path: filePath
      });

      // Ensure we have file metadata
      if (metadata.result['.tag'] !== 'file') {
        throw new Error('Expected file metadata but got folder or deleted metadata');
      }

      const fileMetadata = metadata.result as files.FileMetadataReference;

      return { 
        success: true, 
        path: response.result.path_display,
        metadata: {
          size: fileMetadata.size,
          lastModified: fileMetadata.server_modified
        }
      };
    } catch (error: any) {
      console.error('Failed to upload file to Dropbox:', error);
      
      // Handle specific error cases
      if (error.status === 409) {
        return { 
          success: false, 
          error: 'File already exists and cannot be overwritten' 
        };
      } else if (error.status === 403) {
        return { 
          success: false, 
          error: 'Permission denied to upload to this location' 
        };
      } else if (error.status === 400) {
        return { 
          success: false, 
          error: 'Invalid file path or content' 
        };
      }

      return { 
        success: false, 
        error: error.message || 'Failed to upload file to Dropbox' 
      };
    }
  }

  public async getUrl(filePath: string): Promise<{ success: boolean; error?: string; link?: string; metadata?: FileMetadata }> {
    try {
      if (!this.dropbox) {
        throw new Error('Dropbox client not initialized');
      }

      const response = await this.dropbox.filesGetTemporaryLink({
        path: filePath
      });

      return { 
        success: true, 
        link: response.result.link,
        metadata: response.result.metadata as FileMetadata
      };
    } catch (error: any) {
      console.error('Failed to get temporary link from Dropbox:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to get file link from Dropbox' 
      };
    }
  }

  public async deleteFile(filePath: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    try {
      if (!this.dropbox) {
        throw new Error('Dropbox client not initialized');
      }

      if (!filePath) {
        throw new Error('File path is required');
      }

      // Ensure path starts with a forward slash
      if (!filePath.startsWith('/')) {
        filePath = '/' + filePath;
      }

      // First check if the file exists
      try {
        await this.dropbox.filesGetMetadata({ path: filePath });
      } catch (error: any) {
        if (error.status === 409) {
          throw new Error('File or folder not found');
        }
        throw error;
      }

      const response = await this.dropbox.filesDeleteV2({
        path: filePath
      });

      return { 
        success: true, 
        metadata: response.result.metadata as FileMetadata
      };
    } catch (error: any) {
      console.error('Failed to delete file from Dropbox:', error);
      
      // Handle specific error cases
      if (error.status === 409) {
        return { 
          success: false, 
          error: 'File or folder not found' 
        };
      } else if (error.status === 403) {
        return { 
          success: false, 
          error: 'Permission denied to delete this file' 
        };
      } else if (error.status === 400) {
        return { 
          success: false, 
          error: 'Invalid file path' 
        };
      }

      return { 
        success: false, 
        error: error.message || 'Failed to delete file from Dropbox' 
      };
    }
  }
}

export default DropboxService.getInstance(); 