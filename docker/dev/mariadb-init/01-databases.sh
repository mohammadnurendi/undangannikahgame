#!/bin/bash
# Runs once when the dev MariaDB volume is first created.
# Adds isolated databases for automated tests and the backup/restore drill.
set -euo pipefail
mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" <<SQL
CREATE DATABASE IF NOT EXISTS wedding_testing CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS wedding_restore_drill CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON wedding_testing.* TO '${MARIADB_USER}'@'%';
GRANT ALL PRIVILEGES ON wedding_restore_drill.* TO '${MARIADB_USER}'@'%';
FLUSH PRIVILEGES;
SQL
