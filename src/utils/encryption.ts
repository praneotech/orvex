import crypto from 'crypto';

export class EncryptionService {
  private static readonly ALGORITHM = 'aes-256-gcm';
  private static readonly KEY_LENGTH = 32; // 256 bits
  private static readonly IV_LENGTH = 16; // 128 bits
  private static readonly TAG_LENGTH = 16; // 128 bits

  /**
   * Generate a random encryption key
   */
  static generateKey(): string {
    return crypto.randomBytes(this.KEY_LENGTH).toString('hex');
  }

  /**
   * Generate a random salt for API key hashing
   */
  static generateSalt(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate a fast lookup hash for API key (not for verification, just for finding user)
   */
  static generateLookupHash(apiKey: string): string {
    return crypto.createHash('sha256').update(apiKey).digest('hex');
  }

  /**
   * Hash an API key with salt using PBKDF2
   */
  static hashApiKey(apiKey: string, salt: string): string {
    return crypto.pbkdf2Sync(apiKey, salt, 100000, 64, 'sha512').toString('hex');
  }

  /**
   * Verify an API key against its hash
   */
  static verifyApiKey(apiKey: string, hash: string, salt: string): boolean {
    const computedHash = this.hashApiKey(apiKey, salt);
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(computedHash, 'hex'));
  }

  /**
   * Encrypt file data
   */
  static encryptFile(fileBuffer: Buffer, encryptionKey: string): {
    encryptedData: Buffer;
    iv: string;
    tag: string;
  } {
    const iv = crypto.randomBytes(this.IV_LENGTH);
    const key = Buffer.from(encryptionKey, 'hex');
    const cipher = crypto.createCipheriv(this.ALGORITHM, key, iv);
    cipher.setAAD(Buffer.from('file-encryption', 'utf8'));

    const encrypted = Buffer.concat([
      cipher.update(fileBuffer),
      cipher.final()
    ]);

    const tag = cipher.getAuthTag();

    return {
      encryptedData: encrypted,
      iv: iv.toString('hex'),
      tag: tag.toString('hex')
    };
  }

  /**
   * Decrypt file data
   */
  static decryptFile(
    encryptedBuffer: Buffer,
    encryptionKey: string,
    iv: string,
    tag: string
  ): Buffer {
    const key = Buffer.from(encryptionKey, 'hex');
    const ivBuffer = Buffer.from(iv, 'hex');
    const decipher = crypto.createDecipheriv(this.ALGORITHM, key, ivBuffer);
    decipher.setAAD(Buffer.from('file-encryption', 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, 'hex'));

    const decrypted = Buffer.concat([
      decipher.update(encryptedBuffer),
      decipher.final()
    ]);

    return decrypted;
  }

  /**
   * Encrypt a file encryption key with user's master key
   * This allows the user to decrypt their files but not the superadmin
   */
  static encryptFileKey(fileKey: string, userMasterKey: string): {
    encryptedKey: string;
    iv: string;
  } {
    const iv = crypto.randomBytes(this.IV_LENGTH);
    const key = Buffer.from(userMasterKey, 'hex');
    const cipher = crypto.createCipheriv(this.ALGORITHM, key, iv);
    cipher.setAAD(Buffer.from('key-encryption', 'utf8'));

    const encrypted = Buffer.concat([
      cipher.update(fileKey, 'utf8'),
      cipher.final()
    ]);

    const tag = cipher.getAuthTag();

    // Combine IV, encrypted key, and tag
    const combined = Buffer.concat([iv, encrypted, tag]);

    return {
      encryptedKey: combined.toString('hex'),
      iv: iv.toString('hex')
    };
  }

  /**
   * Decrypt a file encryption key with user's master key
   */
  static decryptFileKey(encryptedKey: string, userMasterKey: string): string {
    const combined = Buffer.from(encryptedKey, 'hex');
    
    const iv = combined.subarray(0, this.IV_LENGTH);
    const tag = combined.subarray(combined.length - this.TAG_LENGTH);
    const encrypted = combined.subarray(this.IV_LENGTH, combined.length - this.TAG_LENGTH);

    const key = Buffer.from(userMasterKey, 'hex');
    const decipher = crypto.createDecipheriv(this.ALGORITHM, key, iv);
    decipher.setAAD(Buffer.from('key-encryption', 'utf8'));
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]);

    return decrypted.toString('utf8');
  }

  /**
   * Generate a secure API key
   */
  static generateApiKey(): string {
    return crypto.randomBytes(32).toString('base64url');
  }

  /**
   * Generate a secure recovery key
   */
  static generateRecoveryKey(): string {
    return crypto.randomBytes(32).toString('base64url');
  }

  /**
   * Hash a recovery key with salt using PBKDF2
   */
  static hashRecoveryKey(recoveryKey: string, salt: string): string {
    return crypto.pbkdf2Sync(recoveryKey, salt, 100000, 64, 'sha512').toString('hex');
  }

  /**
   * Verify a recovery key against its hash
   */
  static verifyRecoveryKey(recoveryKey: string, hash: string, salt: string): boolean {
    const computedHash = this.hashRecoveryKey(recoveryKey, salt);
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(computedHash, 'hex'));
  }

  /**
   * Derive user master key from API key
   */
  static deriveUserMasterKey(apiKey: string): string {
    // Use PBKDF2 to derive a consistent master key from API key
    return crypto.pbkdf2Sync(apiKey, 'user-master-key-salt', 100000, 32, 'sha512').toString('hex');
  }

  /**
   * Derive user master key from recovery key
   * This must derive the SAME master key as the original API key
   */
  static deriveUserMasterKeyFromRecovery(recoveryKey: string): string {
    // Use PBKDF2 to derive the same master key from recovery key
    // This ensures that files encrypted with the original API key can be decrypted with the recovery key
    return crypto.pbkdf2Sync(recoveryKey, 'user-master-key-salt', 100000, 32, 'sha512').toString('hex');
  }
} 