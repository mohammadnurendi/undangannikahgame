<?php

/*
 * PHPUnit bootstrap. Switches the database credentials to the test-only MariaDB user
 * (DB_TEST_USERNAME / DB_TEST_PASSWORD from the container environment) before Laravel boots.
 * That user has no privileges on the development or production database.
 */

$username = getenv('DB_TEST_USERNAME') ?: ($_SERVER['DB_TEST_USERNAME'] ?? null);
$password = getenv('DB_TEST_PASSWORD') ?: ($_SERVER['DB_TEST_PASSWORD'] ?? null);

if (! $username || ! $password) {
    fwrite(STDERR, "DB_TEST_USERNAME and DB_TEST_PASSWORD must be set (see docs/wedding/LOCAL_DEV.md).\n");
    exit(1);
}

foreach (['DB_USERNAME' => $username, 'DB_PASSWORD' => $password] as $key => $value) {
    $_SERVER[$key] = $_ENV[$key] = $value;
    putenv("{$key}={$value}");
}

require __DIR__.'/../vendor/autoload.php';
