/**
 * Domain validation utilities
 */

/**
 * Validate if a domain string is valid
 * @param domain - Domain string to validate
 * @returns true if valid, false otherwise
 */
export function isValidDomain(domain: string): boolean {
  if (!domain || typeof domain !== 'string') {
    return false;
  }

  // Remove whitespace
  const trimmedDomain = domain.trim();
  
  if (trimmedDomain.length === 0) {
    return false;
  }

  // Basic domain regex pattern
  // Allows: example.com, sub.example.com, example.co.uk, etc.
  const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  
  if (!domainRegex.test(trimmedDomain)) {
    return false;
  }

  // Check for valid TLD (at least 2 characters, no consecutive dots)
  const parts = trimmedDomain.split('.');
  if (parts.length < 2) {
    return false;
  }

  // Check each part
  for (const part of parts) {
    if (part.length === 0 || part.length > 63) {
      return false;
    }
    
    // Check for consecutive dots
    if (part.includes('..')) {
      return false;
    }
  }

  // Check TLD length
  const tld = parts[parts.length - 1];
  if (tld.length < 2) {
    return false;
  }

  return true;
}

/**
 * Normalize domain string (trim, lowercase)
 * @param domain - Domain string to normalize
 * @returns normalized domain string
 */
export function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase();
}

/**
 * Validate and normalize a list of domains
 * @param domains - Array of domain strings
 * @returns object with valid domains and any errors
 */
export function validateDomains(domains: string[]): {
  validDomains: string[];
  errors: string[];
} {
  const validDomains: string[] = [];
  const errors: string[] = [];

  if (!Array.isArray(domains)) {
    errors.push('Domains must be an array');
    return { validDomains, errors };
  }

  // Handle empty array (valid case)
  if (domains.length === 0) {
    return { validDomains, errors };
  }

  for (let i = 0; i < domains.length; i++) {
    const domain = domains[i];
    
    if (typeof domain !== 'string') {
      errors.push(`Domain at index ${i} must be a string`);
      continue;
    }

    const normalizedDomain = normalizeDomain(domain);
    
    if (!isValidDomain(normalizedDomain)) {
      errors.push(`Invalid domain at index ${i}: "${domain}"`);
      continue;
    }

    // Check for duplicates within the same list
    if (validDomains.includes(normalizedDomain)) {
      errors.push(`Duplicate domain at index ${i}: "${domain}"`);
      continue;
    }

    validDomains.push(normalizedDomain);
  }

  return { validDomains, errors };
} 