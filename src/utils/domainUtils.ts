// src/utils/domainUtils.ts

interface NormalizedDomain {
  original: string;
  normalized: string;
  isValid: boolean;
  error?: string;
}

/**
 * Validates and normalizes a domain string
 * @param domain The domain string to validate and normalize
 * @returns NormalizedDomain object containing validation results
 */
export const normalizeDomain = (domain: string): NormalizedDomain => {
  const original = domain.trim().toLowerCase();
  
  // Basic validation
  if (!original) {
    return {
      original,
      normalized: '',
      isValid: false,
      error: 'Domain cannot be empty'
    };
  }

  // Remove protocol if present
  let domainWithoutProtocol = original.replace(/^(https?:\/\/)?(www\.)?/, '');

  // Remove any trailing slashes
  domainWithoutProtocol = domainWithoutProtocol.replace(/\/+$/, '');

  // Split into domain and TLD
  const parts = domainWithoutProtocol.split('.');
  
  if (parts.length < 2) {
    return {
      original,
      normalized: '',
      isValid: false,
      error: 'Domain must have at least one subdomain and TLD'
    };
  }

  const tld = parts.pop()!;
  const domainName = parts.join('.');

  // Validate TLD
  if (tld.length < 2) {
    return {
      original,
      normalized: '',
      isValid: false,
      error: 'Invalid TLD'
    };
  }

  // Validate domain name
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(domainName)) {
    return {
      original,
      normalized: '',
      isValid: false,
      error: 'Invalid domain name format'
    };
  }

  const normalized = `${domainName}.${tld}`;

  return {
    original,
    normalized,
    isValid: true
  };
};

/**
 * Validates and normalizes an array of domains
 * @param domains Array of domain strings to validate and normalize
 * @returns Object containing normalized domains and any validation errors
 */
export const normalizeDomains = (domains: string[]): {
  validDomains: string[];
  errors: { domain: string; error: string }[];
} => {
  const results = domains.map(normalizeDomain);
  
  const validDomains = results
    .filter(result => result.isValid)
    .map(result => result.normalized);

  const errors = results
    .filter(result => !result.isValid)
    .map(result => ({
      domain: result.original,
      error: result.error!
    }));

  return { validDomains, errors };
}; 