/**
 * Google Drive Service Tests
 * 
 * Note: These are basic structure tests. For full integration tests,
 * you would need valid Google Drive credentials and a test environment.
 */

import { StorageProvider } from '@prisma/client';

import storageService from '../storageService';

describe('Google Drive Service', () => {
  describe('Provider Support', () => {
    it('should support Google Drive provider', () => {
      const supportedProviders = storageService.getSupportedProviders();
      expect(supportedProviders).toContain(StorageProvider.GOOGLE_DRIVE);
    });

    it('should recognize Google Drive as valid provider', () => {
      const isValid = storageService.isProviderSupported(StorageProvider.GOOGLE_DRIVE);
      expect(isValid).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle unsupported provider gracefully', () => {
      const unsupportedProvider = 'UNSUPPORTED' as StorageProvider;
      const isValid = storageService.isProviderSupported(unsupportedProvider);
      expect(isValid).toBe(false);
    });
  });
}); 