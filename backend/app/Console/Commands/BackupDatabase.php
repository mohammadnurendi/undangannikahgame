<?php

namespace App\Console\Commands;

use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Process;
use RuntimeException;

/**
 * Consistent logical backup with mariadb-dump --single-transaction (InnoDB snapshot, no global lock).
 * Output: gzip file on the private disk. Encryption + off-site copy are added in Phase 7/8.
 */
class BackupDatabase extends Command
{
    protected $signature = 'wedding:backup-database {--database= : Override the database name (e.g. the testing DB)}';

    protected $description = 'Dump the MariaDB database to storage/app/private/backups as .sql.gz';

    public function handle(): int
    {
        $connection = config('database.connections.'.config('database.default'));
        $database = (string) ($this->option('database') ?: $connection['database']);
        if (! preg_match('/^[A-Za-z0-9_]+$/', $database)) {
            $this->error('Nama database tidak valid.');

            return self::FAILURE;
        }

        $directory = storage_path('app/private/backups');
        if (! is_dir($directory) && ! mkdir($directory, 0700, true)) {
            throw new RuntimeException('Cannot create backup directory.');
        }
        $sqlPath = $directory.'/'.$database.'-'.now()->format('Ymd-His').'.sql';

        // Password via environment, never on the command line (visible in process lists).
        $result = Process::env(['MYSQL_PWD' => (string) $connection['password']])->timeout(600)->run([
            'mariadb-dump', '--single-transaction', '--quick', '--routines', '--triggers', '--hex-blob',
            '--skip-ssl-verify-server-cert',
            '--host='.$connection['host'], '--port='.$connection['port'], '--user='.$connection['username'],
            '--result-file='.$sqlPath, $database,
        ]);
        if ($result->failed()) {
            @unlink($sqlPath);
            $this->error('Backup gagal: '.trim($result->errorOutput()));

            return self::FAILURE;
        }

        $gzPath = $sqlPath.'.gz';
        $in = fopen($sqlPath, 'rb');
        $out = gzopen($gzPath, 'wb6');
        if ($in === false || $out === false) {
            @unlink($sqlPath);
            throw new RuntimeException('Cannot open backup files for compression.');
        }
        while (! feof($in)) {
            gzwrite($out, (string) fread($in, 1 << 20));
        }
        fclose($in);
        gzclose($out);
        unlink($sqlPath);
        chmod($gzPath, 0600);

        Audit::record('system.database_backup', null, null, ['database' => $database, 'bytes' => filesize($gzPath)]);
        $this->info($gzPath);

        return self::SUCCESS;
    }
}
