#!/bin/bash
# Runs once when the dev MariaDB volume is first created.
# Tests use their own user that can only reach the test databases (never `wedding`),
# and the app user cannot reach the test databases.
set -euo pipefail
mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" <<SQL
CREATE DATABASE IF NOT EXISTS wedding_testing CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS wedding_restore_drill CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'wedding_test'@'%' IDENTIFIED BY '${DB_TEST_PASSWORD}';
GRANT ALL PRIVILEGES ON wedding_testing.* TO 'wedding_test'@'%';
GRANT ALL PRIVILEGES ON wedding_restore_drill.* TO 'wedding_test'@'%';
FLUSH PRIVILEGES;
SQL
