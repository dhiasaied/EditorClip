<?php

declare(strict_types=1);

namespace App\Twig;

use App\Http\CspNonce;
use Twig\Attribute\AsTwigFunction;

final class AppExtension
{
    public function __construct(private readonly CspNonce $nonce)
    {
    }

    #[AsTwigFunction('csp_nonce')]
    public function cspNonce(): string
    {
        return $this->nonce->get();
    }
}
