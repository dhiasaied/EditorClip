<?php

declare(strict_types=1);

namespace App\Http;

use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Request;

/** The anonymous cookie that ties a browser to its own projects. */
final class Workspace
{
    public const COOKIE = 'editorclip_workspace';

    public static function id(Request $request): ?string
    {
        $id = $request->cookies->get(self::COOKIE);

        return \is_string($id) && preg_match('/^[a-f0-9]{32}$/D', $id) ? $id : null;
    }

    public static function newId(): string
    {
        return bin2hex(random_bytes(16));
    }

    public static function cookie(string $id, Request $request): Cookie
    {
        return Cookie::create(self::COOKIE, $id, new \DateTimeImmutable('+1 year'), '/', null, $request->isSecure(), true, false, Cookie::SAMESITE_LAX);
    }
}
