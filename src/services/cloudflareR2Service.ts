import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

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

class CloudflareR2Service {
  private s3Client: S3Client;
  private bucketName: string;

  constructor() {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
    this.bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || '';

    if (!accountId || !accessKeyId || !secretAccessKey || !this.bucketName) {
      throw new Error('Cloudflare R2 configuration is incomplete. Please check your environment variables.');
    }

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  /**
   * Create a folder in R2 (folders are virtual in S3/R2)
   */
  public async createFolder(folderPath: string): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      // In S3/R2, folders are virtual - they exist when objects are placed in them
      // We create a placeholder file to establish the folder structure
      const folderKey = folderPath.endsWith('/') ? `${folderPath}.keep` : `${folderPath}/.keep`;
      
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: folderKey,
        Body: Buffer.from(''), // Empty file
        ContentType: 'application/octet-stream',
      });

      await this.s3Client.send(command);

      return {
        success: true,
        path: folderPath,
      };
    } catch (error: any) {
      console.error('Failed to create folder in Cloudflare R2:', error);
      return {
        success: false,
        error: `Failed to create folder: ${error.message}`,
      };
    }
  }

  /**
   * Upload a file to R2
   */
  public async uploadFile(
    filePath: string,
    fileContent: Buffer,
    mimeType?: string
  ): Promise<UploadResponse> {
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: filePath,
        Body: fileContent,
        ContentType: mimeType || 'application/octet-stream',
        ContentLength: fileContent.length,
      });

      await this.s3Client.send(command);

      return {
        success: true,
        path: filePath,
        metadata: {
          size: fileContent.length,
          mimeType: mimeType || 'application/octet-stream',
        },
      };
    } catch (error: any) {
      console.error('Failed to upload file to Cloudflare R2:', error);
      return {
        success: false,
        error: `Failed to upload file: ${error.message}`,
      };
    }
  }

  /**
   * Get a presigned URL for file access
   */
  public async getUrl(fileId: string): Promise<{ success: boolean; error?: string; link?: string; metadata?: FileMetadata }> {
    try {
      // First, get file metadata
      const metadataResponse = await this.getFileMetadata(fileId);
      if (!metadataResponse.success) {
        return { success: false, error: 'Failed to get file metadata' };
      }

      // Generate presigned URL (valid for 1 hour)
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: fileId,
      });

      const presignedUrl = await getSignedUrl(this.s3Client, command, { expiresIn: 3600 });

      return {
        success: true,
        link: presignedUrl,
        metadata: metadataResponse.metadata,
      };
    } catch (error: any) {
      console.error('Failed to get file URL from Cloudflare R2:', error);
      return {
        success: false,
        error: `Failed to get file URL: ${error.message}`,
      };
    }
  }

  /**
   * Delete a file from R2
   */
  public async deleteFile(fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    try {
      // Get metadata before deletion
      const metadataResponse = await this.getFileMetadata(fileId);
      
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: fileId,
      });

      await this.s3Client.send(command);

      return {
        success: true,
        metadata: metadataResponse.metadata,
      };
    } catch (error: any) {
      console.error('Failed to delete file from Cloudflare R2:', error);
      return {
        success: false,
        error: `Failed to delete file: ${error.message}`,
      };
    }
  }

  /**
   * Get file metadata from R2
   */
  public async getFileMetadata(fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucketName,
        Key: fileId,
      });

      const response = await this.s3Client.send(command);

      const metadata: FileMetadata = {
        id: fileId,
        name: fileId.split('/').pop() || fileId,
        size: response.ContentLength || 0,
        mimeType: response.ContentType || 'application/octet-stream',
        lastModified: response.LastModified,
        etag: response.ETag,
      };

      return {
        success: true,
        metadata,
      };
    } catch (error: any) {
      console.error('Failed to get file metadata from Cloudflare R2:', error);
      return {
        success: false,
        error: `Failed to get file metadata: ${error.message}`,
      };
    }
  }

  /**
   * Download file content from R2
   */
  public async downloadFile(fileId: string): Promise<{ success: boolean; data?: Buffer; error?: string }> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: fileId,
      });

      const response = await this.s3Client.send(command);
      
      if (!response.Body) {
        return { success: false, error: 'File not found or empty' };
      }

      // Convert stream to buffer
      const chunks: Uint8Array[] = [];
      for await (const chunk of response.Body as any) {
        chunks.push(chunk);
      }
      const buffer = Buffer.concat(chunks);

      return {
        success: true,
        data: buffer,
      };
    } catch (error: any) {
      console.error('Failed to download file from Cloudflare R2:', error);
      return {
        success: false,
        error: `Failed to download file: ${error.message}`,
      };
    }
  }

  /**
   * List files in a folder
   */
  public async listFiles(folderPath: string): Promise<{ success: boolean; files?: string[]; error?: string }> {
    try {
      const { ListObjectsV2Command } = await import('@aws-sdk/client-s3');
      
      const command = new ListObjectsV2Command({
        Bucket: this.bucketName,
        Prefix: folderPath.endsWith('/') ? folderPath : `${folderPath}/`,
        Delimiter: '/',
      });

      const response = await this.s3Client.send(command);
      
      const files = response.Contents?.map((obj: any) => obj.Key || '').filter((key: string) => key) || [];

      return {
        success: true,
        files,
      };
    } catch (error: any) {
      console.error('Failed to list files from Cloudflare R2:', error);
      return {
        success: false,
        error: `Failed to list files: ${error.message}`,
      };
    }
  }
}

export default new CloudflareR2Service(); 