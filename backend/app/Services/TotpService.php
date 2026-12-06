<?php

namespace App\Services;

class TotpService
{
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function generateSecret(int $length = 32): string
    {
        $bytes = random_bytes($length);
        $secret = '';
        for ($i = 0; $i < $length; $i++) {
            $secret .= self::BASE32_ALPHABET[ord($bytes[$i]) & 31];
        }

        return $secret;
    }

    public function getProvisioningUri(string $serviceNumber, string $secret, string $issuer = 'NIS-IAMS'): string
    {
        $label = rawurlencode("{$issuer}:{$serviceNumber}");
        $issuerParam = rawurlencode($issuer);

        return "otpauth://totp/{$label}?secret={$secret}&issuer={$issuerParam}&algorithm=SHA1&digits=6&period=30";
    }

    public function verifyCode(string $secret, string $code, int $window = 1, ?int $timestamp = null): bool
    {
        $cleanCode = preg_replace('/\s+/', '', $code) ?? '';
        if (! preg_match('/^\d{6}$/', $cleanCode)) {
            return false;
        }

        $now = $timestamp ?? time();
        $timeSlice = (int) floor($now / 30);

        for ($offset = -$window; $offset <= $window; $offset++) {
            $expected = $this->calculateCode($secret, $timeSlice + $offset);
            if (hash_equals($expected, $cleanCode)) {
                return true;
            }
        }

        return false;
    }

    public function calculateCode(string $secret, int $timeSlice): string
    {
        $key = $this->base32Decode($secret);
        $timeBytes = pack('N*', 0).pack('N*', $timeSlice);
        $hash = hash_hmac('sha1', $timeBytes, $key, true);
        $offset = ord(substr($hash, -1)) & 0x0F;
        $truncated = unpack('N', substr($hash, $offset, 4));
        $value = (($truncated[1] ?? 0) & 0x7FFFFFFF) % 1000000;

        return str_pad((string) $value, 6, '0', STR_PAD_LEFT);
    }

    private function base32Decode(string $secret): string
    {
        $secret = strtoupper(preg_replace('/[^A-Z2-7]/i', '', $secret) ?? '');
        $bits = '';
        $len = strlen($secret);
        for ($i = 0; $i < $len; $i++) {
            $pos = strpos(self::BASE32_ALPHABET, $secret[$i]);
            if ($pos === false) {
                continue;
            }
            $bits .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
        }

        $bytes = '';
        $bitLen = strlen($bits);
        for ($i = 0; $i + 8 <= $bitLen; $i += 8) {
            $bytes .= chr((int) bindec(substr($bits, $i, 8)));
        }

        return $bytes;
    }
}
