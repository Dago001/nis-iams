<?php

namespace App\Services;

use InvalidArgumentException;

class SsrfProtectionService
{
    /**
     * Blocked cloud metadata and link-local CIDR prefixes (always denied).
     */
    private const ALWAYS_BLOCKED_HOSTS = [
        '169.254.169.254',
        'metadata.google.internal',
        'metadata.goog',
        '0.0.0.0',
    ];

    /**
     * Validate an outbound URL against scheme, credential, SSRF IP, and host allowlist rules.
     *
     * @param  list<string>  $extraAllowedHosts
     *
     * @throws InvalidArgumentException
     */
    public function assertSafeUrl(string $url, array $extraAllowedHosts = []): void
    {
        $parsed = parse_url($url);
        if (! is_array($parsed) || empty($parsed['scheme']) || empty($parsed['host'])) {
            throw new InvalidArgumentException('Invalid URL format.');
        }

        $scheme = strtolower($parsed['scheme']);
        if (! in_array($scheme, ['http', 'https'], true)) {
            throw new InvalidArgumentException('Only HTTP and HTTPS protocols are permitted for outbound integration URLs.');
        }

        if (isset($parsed['user']) || isset($parsed['pass'])) {
            throw new InvalidArgumentException('Embedded credentials in URLs are prohibited.');
        }

        $host = strtolower(trim($parsed['host'], '[]'));

        if (in_array($host, self::ALWAYS_BLOCKED_HOSTS, true)) {
            throw new InvalidArgumentException('Target host is blocked by SSRF protection policy.');
        }

        $allowedHosts = array_values(array_unique(array_map(
            'strtolower',
            array_merge(
                (array) config('nis.security.allowed_outbound_hosts', []),
                $extraAllowedHosts
            )
        )));

        $isExplicitlyAllowlisted = $this->hostMatchesAllowlist($host, $allowedHosts);

        if (! $isExplicitlyAllowlisted) {
            throw new InvalidArgumentException("Host '{$host}' is not in the approved NIS-IAMS outbound network allowlist.");
        }

        // Always block AWS/GCP/Azure link-local metadata IP range 169.254.0.0/16 even if DNS resolves there.
        $resolvedIp = filter_var($host, FILTER_VALIDATE_IP) ? $host : gethostbyname($host);
        if (filter_var($resolvedIp, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            if (str_starts_with($resolvedIp, '169.254.') || $resolvedIp === '0.0.0.0') {
                throw new InvalidArgumentException('Resolved IP address falls in a prohibited link-local/metadata range.');
            }
        }
    }

    /**
     * Check whether a hostname matches exact entries or wildcard domain entries (*.immigration.gov.ng).
     *
     * @param  list<string>  $allowlist
     */
    private function hostMatchesAllowlist(string $host, array $allowlist): bool
    {
        foreach ($allowlist as $allowed) {
            if ($allowed === '') {
                continue;
            }
            if ($allowed === $host) {
                return true;
            }
            if (str_starts_with($allowed, '*.')) {
                $suffix = substr($allowed, 1); // .immigration.gov.ng
                if (str_ends_with($host, $suffix) && strlen($host) > strlen($suffix)) {
                    return true;
                }
            }
        }

        return false;
    }
}
