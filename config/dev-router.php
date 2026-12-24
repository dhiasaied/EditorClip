<?php

// Router for PHP's built-in web server (php -S): serve real files from public/,
// send everything else — including AssetMapper's /assets/* in dev — to Symfony.
$path = parse_url($_SERVER['REQUEST_URI'], \PHP_URL_PATH);
$file = __DIR__.'/../public'.$path;

if ('/' !== $path && is_file($file)) {
    return false;
}

$_SERVER['SCRIPT_FILENAME'] = __DIR__.'/../public/index.php';
$_SERVER['SCRIPT_NAME'] = '/index.php';

require __DIR__.'/../public/index.php';
