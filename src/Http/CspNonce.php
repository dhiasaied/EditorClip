<?php

namespace App\Http;

/** One random nonce per request, shared by the templates and the CSP header. */
final class CspNonce
{
    private ?string $value = null;

    public function get(): string
    {
        return $this->value ??= base64_encode(random_bytes(16));
    }

    public function reset(): void
    {
        $this->value = null;
    }
}
