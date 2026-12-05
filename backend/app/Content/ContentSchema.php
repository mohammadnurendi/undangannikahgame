<?php

namespace App\Content;

use App\Models\ContentAsset;
use Carbon\CarbonImmutable;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * The editable content of the invitation. One field list per section drives server validation, the dashboard
 * form, defaults (identical to the game's built-in data files) and the shape sent to the game.
 * IDs of chapters, stations, greeting lines and costume parts are fixed: they map to engine scenes and art.
 */
class ContentSchema
{
    public const SECTIONS = [
        'couple' => 'Profil Pengantin',
        'event' => 'Jadwal Acara',
        'gallery' => 'Galeri',
        'story' => 'Kisah Kami',
        'audio' => 'Audio & Sambutan',
        'game' => 'Pengaturan Game',
    ];

    // Phase 6.1 story (8 chapters). Older stored versions without new chapters are filled from these (fill()).
    public const CHAPTERS = [
        'sd' => ['Sejak SD', 7, 'Sejak SD kami sudah berteman. Belum ada rasa apa-apa, cuma dua bocah yang seru bermain bersama.'],
        'lulus' => ['Lulus SD', 5.6, 'Lulus SD, kami berpisah untuk melanjutkan pendidikan masing-masing.'],
        'pondok' => ['Enam Tahun Mondok', 7, 'Enam tahun kami mondok di tempat yang berbeda, sibuk belajar dan mengaji.'],
        'sahabat' => ['Kabar Baru', 7, 'Selesai mondok, di awal kuliah kami mulai berkabar lagi, berbagi cerita dan pengalaman.'],
        'rasa' => ['Salah Tingkah', 6.6, 'Sekitar semester empat, obrolan kami makin sering… dan entah kenapa jadi sering salah tingkah.'],
        'taaruf' => ['Ta’aruf', 6.4, 'Kami memutuskan untuk ta’aruf, saling mengenal dengan niat yang serius.'],
        'bersama' => ['Mantap Melangkah', 6.8, 'Setelah merasa cocok, kami mantap melangkah ke jenjang yang lebih serius.'],
        'nikah' => ['Menuju Halal', 8.6, 'Dan kini, dengan izin Allah, kami akan menikah.'],
    ];

    public const COSTUMES = [
        'rifqi-sd' => ['baju' => '#f7f5f0', 'celana' => '#c62f2b', 'sepatu' => '#3a3433'],
        'nadzhifah-sd' => ['kerudung' => '#8f7d7f', 'baju' => '#f7f5f0', 'rok' => '#c62f2b', 'sepatu' => '#3a3433'],
        'rifqi-santri' => ['baju' => '#f3eee2', 'celana' => '#35624f'],
        'nadzhifah-santri' => ['kerudung' => '#8f7d7f', 'baju' => '#7d4a5c', 'rok' => '#7d4a5c'],
        'rifqi-dewasa' => ['baju' => '#3d5b88', 'celana' => '#56463b'],
        'nadzhifah-dewasa' => ['kerudung' => '#8f7d7f', 'baju' => '#f2e7d4', 'rok' => '#8d6677'],
    ];

    /**
     * Greeting (Phase 6.1 revision): animated dialogue without voice — [speaker, default text, built-in audio ('' = none)].
     * Uploaded audio per line is still stored (feature kept) but this version of the game does not play it.
     */
    public const GREETING = [
        'l1' => ['both', 'Surprise! It’s our special day!', ''],
        'l2' => ['bride', 'Terima kasih sudah membuka undangan ini.', ''],
        'l3' => ['groom', 'Knock, knock!', ''],
        'l4' => ['bride', 'Who’s there?', ''],
        'l5' => ['both', 'Dua orang yang sedang berbahagia dan ingin berbagi kabar baik!', ''],
        'l6' => ['groom', 'Kami sedang mempersiapkan satu hari penuh makna, cerita, dan kebahagiaan.', ''],
        'l7' => ['bride', 'Semoga kalian bisa merasakan antusiasmenya yaaa!', ''],
        'l8' => ['both', 'Your presence means a lot to us!', ''],
    ];

    /** [title, subtitle, dialog title, guard line (null = no guard)] — positions and art stay in the engine. */
    public const STATIONS = [
        'rsvp' => ['Buku Tamu', 'Konfirmasi kehadiran', 'Konfirmasi kehadiran', 'Wilujeng sumping! Isi buku tamu dulu, ya.'],
        'gallery' => ['Galeri', 'Cerita dalam gambar', 'Galeri kenangan', 'Lihat dulu galeri kenangannya, yuk!'],
        'event' => ['Acara', 'Waktu & lokasi', 'Hari bahagia kami', 'Catat dulu waktu & tempat acaranya, ya.'],
        'gift' => ['Amplop', 'Tanda kasih', 'Hadiah pernikahan', 'Mampir dulu ke pos Amplop, ya.'],
        'wishes' => ['Ucapan', 'Doa untuk berdua', 'Doa & ucapan', 'Titip doa untuk pengantin dulu, yuk!'],
        'couple' => ['Pelaminan', 'Yadul & Nazhifa', 'Yadul & Nazhifa', null],
    ];

    public const NPC_LINES = [
        'Wilujeng sumping!', 'Sudah isi buku tamu?', 'Galerinya manis sekali.',
        'Pelaminan ada di ujung jalan, lho.', 'Jangan lupa titip doa, ya.', 'Dekorasinya cantik, masya Allah.',
        'Coba ketuk pohon kambojanya!', 'Sampai jumpa di resepsi!', 'Lampunya nyala kalau sudah senja.',
    ];

    private const SPEAKERS = ['groom' => 'Yadul', 'bride' => 'Nazhifa', 'both' => 'Bersama'];

    /**
     * Field descriptors: key (dot path), label, type (text|textarea|number|color|datetime|url|image|audio|list),
     * required, max (chars or items), min/step (numbers), group, hint; lists carry item "fields".
     *
     * @return list<array<string, mixed>>
     */
    public static function fields(string $section): array
    {
        return match ($section) {
            'couple' => [
                ...self::person('groom', 'Mempelai pria'),
                ...self::person('bride', 'Mempelai wanita'),
                ['key' => 'closing', 'label' => 'Pesan penutup di Pelaminan', 'type' => 'textarea', 'required' => true, 'max' => 300, 'group' => 'Pelaminan'],
            ],
            'event' => [
                ...self::eventFields('akad', 'Akad nikah'),
                ...self::eventFields('resepsi', 'Resepsi'),
                ['key' => 'venue.name', 'label' => 'Nama tempat', 'type' => 'text', 'max' => 120, 'group' => 'Lokasi'],
                ['key' => 'venue.address', 'label' => 'Alamat', 'type' => 'textarea', 'max' => 300, 'group' => 'Lokasi'],
                ['key' => 'venue.mapsUrl', 'label' => 'Tautan Google Maps', 'type' => 'url', 'max' => 2048, 'group' => 'Lokasi',
                    'hint' => 'Hanya tautan Google Maps (maps.app.goo.gl atau google.com/maps).'],
            ],
            'gallery' => [
                ['key' => 'video', 'label' => 'Video prewedding (opsional, MP4 H.264)', 'type' => 'video', 'group' => 'Video',
                    'hint' => 'Diputar hanya setelah tamu menekan Play; musik latar dijeda selama video diputar.'],
                ['key' => 'videoPoster', 'label' => 'Poster video', 'type' => 'image', 'group' => 'Video'],
                ['key' => 'videoCaption', 'label' => 'Judul video', 'type' => 'text', 'max' => 120, 'group' => 'Video'],
                ['key' => 'items', 'label' => 'Foto', 'type' => 'list', 'max' => 24, 'group' => 'Galeri', 'item' => 'foto', 'fields' => [
                    ['key' => 'image', 'label' => 'Foto', 'type' => 'image', 'required' => true],
                    ['key' => 'alt', 'label' => 'Deskripsi untuk pembaca layar', 'type' => 'text', 'required' => true, 'max' => 200],
                    ['key' => 'caption', 'label' => 'Keterangan', 'type' => 'text', 'max' => 200],
                ]],
            ],
            'story' => [
                ['key' => 'intro.kicker', 'label' => 'Kalimat pembuka', 'type' => 'text', 'required' => true, 'max' => 60, 'group' => 'Kartu pembuka'],
                ['key' => 'intro.title', 'label' => 'Judul', 'type' => 'text', 'required' => true, 'max' => 40, 'group' => 'Kartu pembuka'],
                ['key' => 'intro.names', 'label' => 'Nama', 'type' => 'text', 'required' => true, 'max' => 60, 'group' => 'Kartu pembuka'],
                ...collect(['groom' => 'pria', 'bride' => 'wanita'])->flatMap(fn ($who, $key) => [
                    ['key' => "pondok.{$key}.line1", 'label' => "Papan pondok mempelai {$who} (baris 1)", 'type' => 'text', 'required' => true, 'max' => 30, 'group' => 'Papan pondok'],
                    ['key' => "pondok.{$key}.line2", 'label' => "Papan pondok mempelai {$who} (baris 2)", 'type' => 'text', 'required' => true, 'max' => 30, 'group' => 'Papan pondok'],
                ])->values()->all(),
                ...collect(self::CHAPTERS)->keys()->flatMap(fn ($id, $i) => [
                    ['key' => "chapters.{$id}.title", 'label' => 'Judul', 'type' => 'text', 'required' => true, 'max' => 40, 'group' => 'Bagian '.($i + 1).' · '.$id],
                    ['key' => "chapters.{$id}.text", 'label' => 'Narasi', 'type' => 'textarea', 'required' => true, 'max' => 220, 'group' => 'Bagian '.($i + 1).' · '.$id],
                    ['key' => "chapters.{$id}.seconds", 'label' => 'Lama (detik)', 'type' => 'number', 'required' => true, 'min' => 4, 'max' => 20, 'step' => 0.1, 'group' => 'Bagian '.($i + 1).' · '.$id],
                ])->values()->all(),
                ['key' => 'ending.title', 'label' => 'Judul', 'type' => 'text', 'required' => true, 'max' => 40, 'group' => 'Penutup'],
                ['key' => 'ending.text', 'label' => 'Kalimat', 'type' => 'text', 'required' => true, 'max' => 160, 'group' => 'Penutup'],
                ['key' => 'ending.seconds', 'label' => 'Lama (detik)', 'type' => 'number', 'required' => true, 'min' => 2, 'max' => 8, 'step' => 0.1, 'group' => 'Penutup'],
                ...collect(self::COSTUMES)->flatMap(fn ($parts, $costume) => collect($parts)->keys()->map(fn ($part) => [
                    'key' => "costumes.{$costume}.{$part}", 'label' => ucfirst($part), 'type' => 'color', 'required' => true, 'group' => 'Kostum · '.$costume,
                ]))->values()->all(),
            ],
            'audio' => [
                ...collect(self::GREETING)->flatMap(fn ($line, $id) => [
                    ['key' => "lines.{$id}.text", 'label' => 'Teks dialog', 'type' => 'textarea', 'required' => true, 'max' => 200,
                        'group' => 'Sambutan '.substr($id, 1).' · '.self::SPEAKERS[$line[0]], 'hint' => '{nama} diganti nama tamu.'],
                    ['key' => "lines.{$id}.audio", 'label' => 'Rekaman suara (disimpan; versi ini tanpa suara, belum diputar)', 'type' => 'audio', 'group' => 'Sambutan '.substr($id, 1).' · '.self::SPEAKERS[$line[0]]],
                ])->values()->all(),
                ['key' => 'music', 'label' => 'Musik 1: film, judul & sambutan (kosong = gamelan bawaan)', 'type' => 'audio', 'group' => 'Musik',
                    'hint' => 'Diputar berulang sampai tamu menekan "Lanjutkan perjalanan". Diunduh setelah tamu mengizinkan suara.'],
                ['key' => 'musicGame', 'label' => 'Musik 2: perjalanan di taman sampai pelaminan', 'type' => 'audio', 'group' => 'Musik',
                    'hint' => 'Mulai dari awal saat masuk game, diputar berulang. Kosong = tetap memakai Musik 1.'],
                ['key' => 'musicVolume', 'label' => 'Volume Musik 1 (%)', 'type' => 'number', 'required' => true, 'min' => 0, 'max' => 100, 'step' => 1, 'group' => 'Musik',
                    'hint' => 'Samakan kenyaringan kedua musik. Maksimal 100% (tidak pernah dikuatkan, jadi tidak pecah).'],
                ['key' => 'musicGameVolume', 'label' => 'Volume Musik 2 (%)', 'type' => 'number', 'required' => true, 'min' => 0, 'max' => 100, 'step' => 1, 'group' => 'Musik'],
            ],
            'game' => [
                ...collect(self::STATIONS)->flatMap(function (array $station, string $id) {
                    $group = 'Pos · '.$station[0];
                    $fields = [
                        ['key' => "stations.{$id}.title", 'label' => 'Nama pos (peta & papan)', 'type' => 'text', 'required' => true, 'max' => 18, 'group' => $group],
                        ['key' => "stations.{$id}.subtitle", 'label' => 'Keterangan di papan', 'type' => 'text', 'required' => true, 'max' => 40, 'group' => $group],
                        ['key' => "stations.{$id}.dialogTitle", 'label' => 'Judul dialog', 'type' => 'text', 'required' => true, 'max' => 40, 'group' => $group],
                    ];
                    if ($station[3] !== null) {
                        $fields[] = ['key' => "stations.{$id}.guard", 'label' => 'Ajakan penjaga pos', 'type' => 'text', 'required' => true, 'max' => 100, 'group' => $group];
                    }

                    return $fields;
                })->values()->all(),
                ['key' => 'npcLines', 'label' => 'Sapaan tamu lain (NPC)', 'type' => 'list', 'min' => 1, 'max' => 12, 'group' => 'Tamu lain', 'item' => 'kalimat', 'fields' => [
                    ['key' => 'text', 'label' => 'Kalimat', 'type' => 'text', 'required' => true, 'max' => 60],
                ]],
            ],
            default => throw new \InvalidArgumentException("Unknown content section {$section}"),
        };
    }

    /** @return array<string, mixed> stored data equal to the game's built-in content */
    public static function defaults(string $section): array
    {
        return match ($section) {
            'couple' => [
                'groom' => ['name' => 'Muhammad Rifqi Iyadul Husni', 'shortName' => 'Yadul', 'instagram' => 'rifqimuhammad522',
                    'parents' => 'Putra pertama dari tiga bersaudara, dari Bapak Samuri, M.Pd. dan Ibu Yayah Rockayah, S.Pd.', 'photo' => null],
                'bride' => ['name' => 'Nazhifa Rahmani Syarifah', 'shortName' => 'Nazhifa', 'instagram' => 'nazzzhhhhhhhhhh',
                    'parents' => 'Putri ketiga dari tiga bersaudara, dari Bapak Drs. H. Syarif Abdullah, M.Ag. dan Ibu Oneng Roesmiati, S.Pd.', 'photo' => null],
                'closing' => 'Terima kasih sudah menemani Yadul dan Nazhifa. Semoga doa dan kebahagiaan baik selalu menyertai kita.',
            ],
            // Ahad, 27 Desember 2026 (WIB → UTC). No end times: the reception runs "sampai selesai".
            'event' => [
                'akad' => ['title' => 'Akad nikah', 'startsAt' => '2026-12-27T01:00:00Z', 'endsAt' => null, 'place' => 'Masjid Agung Assalaam', 'timeNote' => null],
                'resepsi' => ['title' => 'Resepsi', 'startsAt' => '2026-12-27T04:00:00Z', 'endsAt' => null, 'place' => 'Aula Masjid Agung Assalaam', 'timeNote' => 'sampai selesai'],
                'venue' => ['name' => 'Masjid Agung Assalaam', 'address' => 'Jl. Babakan No. 9, RT 01/RW 01, Ciburial, Dago Atas, Bandung', 'mapsUrl' => 'https://maps.app.goo.gl/4jjPf27UDL9KAkFx6'],
            ],
            'gallery' => ['items' => [], 'video' => null, 'videoPoster' => null, 'videoCaption' => null],
            'story' => [
                'intro' => ['kicker' => 'Bismillahirrahmanirrahim', 'title' => 'Kisah Kami', 'names' => 'Yadul & Nazhifa'],
                'pondok' => ['groom' => ['line1' => 'Pondok', 'line2' => 'Pesantren Putra'], 'bride' => ['line1' => 'Pondok', 'line2' => 'Pesantren Putri']],
                'chapters' => collect(self::CHAPTERS)->map(fn ($c) => ['title' => $c[0], 'text' => $c[2], 'seconds' => $c[1]])->all(),
                'ending' => ['title' => 'Yadul & Nazhifa', 'text' => 'Dengan penuh syukur, kami mengundangmu hadir di hari bahagia kami.', 'seconds' => 3.6],
                'costumes' => self::COSTUMES,
            ],
            'audio' => ['lines' => collect(self::GREETING)->map(fn ($l) => ['text' => $l[1], 'audio' => null])->all(), 'music' => null, 'musicGame' => null, 'musicVolume' => 100, 'musicGameVolume' => 100],
            'game' => [
                'stations' => collect(self::STATIONS)->map(fn ($s) => array_filter(['title' => $s[0], 'subtitle' => $s[1], 'dialogTitle' => $s[2], 'guard' => $s[3]], fn ($v) => $v !== null))->all(),
                'npcLines' => array_map(fn ($text) => ['text' => $text], self::NPC_LINES),
            ],
            default => throw new \InvalidArgumentException("Unknown content section {$section}"),
        };
    }

    /**
     * Validates form input and returns normalised stored data (dates in UTC). Throws with dot-path errors.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public static function validate(string $section, array $input): array
    {
        $fields = self::fields($section);
        $rules = [];
        foreach ($fields as $field) {
            if ($field['type'] === 'list') {
                $rules[$field['key']] = ['present', 'array', 'min:'.($field['min'] ?? 0), 'max:'.$field['max']];
                foreach ($field['fields'] as $item) {
                    $rules[$field['key'].'.*.'.$item['key']] = self::rule($item);
                }

                continue;
            }
            $rules[$field['key']] = self::rule($field);
        }
        $validator = validator($input, $rules, [
            'required' => 'Wajib diisi.',
            'present' => 'Wajib diisi.',
            'max' => 'Terlalu panjang (maksimal :max).',
            'min' => 'Terlalu kecil (minimal :min).',
            'numeric' => 'Harus berupa angka.',
            'regex' => 'Format tidak valid.',
            'date_format' => 'Tanggal & jam tidak valid.',
            'exists' => 'Berkas tidak ditemukan. Unggah ulang.',
            'array' => 'Format tidak valid.',
        ]);
        $validator->after(function ($v) use ($section, $input) {
            if ($section !== 'event') {
                return;
            }
            foreach (['akad', 'resepsi'] as $id) {
                $start = Arr::get($input, "{$id}.startsAt");
                $end = Arr::get($input, "{$id}.endsAt");
                if ($end && ! $start) {
                    $v->errors()->add("{$id}.startsAt", 'Isi waktu mulai terlebih dahulu.');
                } elseif ($start && $end && $end <= $start) {
                    $v->errors()->add("{$id}.endsAt", 'Waktu selesai harus setelah waktu mulai.');
                }
            }
        });
        $validated = $validator->validate();

        return self::normalise($fields, $validated);
    }

    /**
     * Stored data → form values (dates shown in WIB).
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public static function toForm(string $section, array $data): array
    {
        $data = self::fill($section, $data);
        foreach (self::fields($section) as $field) {
            if ($field['type'] === 'datetime' && ($value = Arr::get($data, $field['key']))) {
                Arr::set($data, $field['key'], CarbonImmutable::parse($value)->setTimezone(config('wedding.display_timezone'))->format('Y-m-d\TH:i'));
            }
        }

        return $data;
    }

    /**
     * Stored data → the game's shapes (only what the game reads; secret-free by construction).
     *
     * @param  array<string, mixed>  $d
     * @return array<string, mixed>
     */
    public static function toGame(string $section, array $d): array
    {
        $d = self::fill($section, $d);
        $asset = fn (?string $id) => $id ? ContentAsset::url($id) : null;
        $tz = config('wedding.display_timezone');
        $wib = fn (?string $iso, string $format) => $iso ? CarbonImmutable::parse($iso)->setTimezone($tz)->format($format) : '';

        return match ($section) {
            'couple' => ['couple' => [
                'groom' => [...Arr::except($d['groom'], 'photo'), 'photo' => $asset($d['groom']['photo'])],
                'bride' => [...Arr::except($d['bride'], 'photo'), 'photo' => $asset($d['bride']['photo'])],
                'closing' => $d['closing'],
            ]],
            'event' => [
                'events' => array_map(fn ($id) => [
                    'id' => $id, 'title' => $d[$id]['title'],
                    'date' => $wib($d[$id]['startsAt'], 'Y-m-d'), 'time' => $wib($d[$id]['startsAt'], 'H:i'), 'endTime' => $wib($d[$id]['endsAt'], 'H:i'),
                    'place' => $d[$id]['place'] ?? '', 'timeNote' => $d[$id]['timeNote'] ?? '',
                ], ['akad', 'resepsi']),
                'venue' => array_map(fn ($v) => $v ?? '', $d['venue']),
            ],
            'gallery' => [
                'gallery' => array_map(fn ($item) => ['src' => $asset($item['image']), 'alt' => $item['alt'], 'caption' => $item['caption'] ?? ''], $d['items']),
                'galleryVideo' => $d['video'] ? ['src' => $asset($d['video']), 'poster' => $asset($d['videoPoster']), 'caption' => $d['videoCaption'] ?? ''] : null,
            ],
            'story' => ['story' => [
                ...Arr::only($d, ['intro', 'pondok', 'ending', 'costumes']),
                'chapters' => array_map(fn ($id) => ['id' => $id, ...$d['chapters'][$id]], array_keys(self::CHAPTERS)),
            ]],
            'audio' => [
                'greeting' => ['lines' => collect(self::GREETING)->map(fn ($line, $id) => [
                    'speaker' => $line[0], 'text' => $d['lines'][$id]['text'], 'audio' => $asset($d['lines'][$id]['audio']) ?? $line[2],
                ])->values()->all()],
                'music' => ['src' => $asset($d['music']) ?? '', 'gameSrc' => $asset($d['musicGame']) ?? '',
                    'volume' => round($d['musicVolume'] / 100, 2), 'gameVolume' => round($d['musicGameVolume'] / 100, 2)],
            ],
            'game' => [
                'stations' => array_map(fn ($id) => ['id' => $id, ...$d['stations'][$id]], array_keys(self::STATIONS)),
                'npcLines' => array_column($d['npcLines'], 'text'),
            ],
            default => [],
        };
    }

    /**
     * Asset ids referenced by stored data (for publishing checks and public asset access).
     *
     * @param  array<string, mixed>  $data
     * @return list<string>
     */
    public static function assetIds(string $section, array $data): array
    {
        $ids = [];
        foreach (self::fields($section) as $field) {
            if ($field['type'] === 'list') {
                foreach (Arr::get($data, $field['key'], []) as $item) {
                    foreach ($field['fields'] as $sub) {
                        in_array($sub['type'], ['image', 'audio', 'video'], true) && ($item[$sub['key']] ?? null) && $ids[] = $item[$sub['key']];
                    }
                }
            } elseif (in_array($field['type'], ['image', 'audio', 'video'], true) && ($id = Arr::get($data, $field['key']))) {
                $ids[] = $id;
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * @param  array<string, mixed>  $field
     * @return list<mixed>
     */
    private static function rule(array $field): array
    {
        $presence = ($field['required'] ?? false) ? 'required' : 'nullable';

        return match ($field['type']) {
            'text', 'textarea' => [$presence, 'string', 'max:'.$field['max']],
            'number' => [$presence, 'numeric', 'min:'.$field['min'], 'max:'.$field['max']],
            'color' => [$presence, 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'instagram' => [$presence, 'string', 'regex:/^[A-Za-z0-9._]{1,30}$/'],
            'datetime' => [$presence, 'date_format:Y-m-d\TH:i'],
            'url' => [$presence, 'string', 'max:'.$field['max'], function (string $attribute, mixed $value, \Closure $fail) {
                if (! self::isMapsUrl((string) $value)) {
                    $fail('Hanya tautan Google Maps (https) yang diizinkan.');
                }
            }],
            'image', 'audio', 'video' => [$presence, 'string', Rule::exists('content_assets', 'id')->where('kind', $field['type'])],
            default => throw new \InvalidArgumentException('Unknown field type '.$field['type']),
        };
    }

    /** Same allowlist as the game (app.js validMapsUrl), https only. */
    public static function isMapsUrl(string $value): bool
    {
        $url = parse_url($value);
        if (! is_array($url) || ($url['scheme'] ?? '') !== 'https' || isset($url['user']) || isset($url['pass'])) {
            return false;
        }
        $host = strtolower($url['host'] ?? '');

        return $host === 'maps.app.goo.gl' || (bool) preg_match('/^maps\.google\.(com|co\.id)$/', $host)
            || (preg_match('/^(www\.)?google\.(com|co\.id)$/', $host) && preg_match('#^/maps(/|$)#', $url['path'] ?? ''));
    }

    /**
     * @param  list<array<string, mixed>>  $fields
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    private static function normalise(array $fields, array $input): array
    {
        $data = [];
        foreach ($fields as $field) {
            if ($field['type'] === 'list') {
                $items = array_map(function ($item) use ($field) {
                    $clean = [];
                    foreach ($field['fields'] as $sub) {
                        $clean[$sub['key']] = self::clean($sub, $item[$sub['key']] ?? null);
                    }

                    return $clean;
                }, array_values((array) Arr::get($input, $field['key'], [])));
                Arr::set($data, $field['key'], $items);

                continue;
            }
            Arr::set($data, $field['key'], self::clean($field, Arr::get($input, $field['key'])));
        }

        return $data;
    }

    /** @param  array<string, mixed>  $field */
    private static function clean(array $field, mixed $value): mixed
    {
        if ($value === null || $value === '') {
            return null;
        }

        return match ($field['type']) {
            'number' => round((float) $value, 1),
            'color' => strtolower((string) $value),
            'datetime' => CarbonImmutable::createFromFormat('Y-m-d\TH:i', (string) $value, config('wedding.display_timezone'))->utc()->format('Y-m-d\TH:i:s\Z'),
            // Plain text only: control characters removed; line breaks kept for textareas.
            'text', 'url', 'instagram' => trim((string) preg_replace('/\p{C}+/u', '', (string) $value)),
            'textarea' => trim((string) preg_replace('/[^\P{C}\n]+/u', '', str_replace(["\r\n", "\r"], "\n", (string) $value))),
            default => $value,
        };
    }

    /**
     * Versions saved before a field existed (e.g. Phase 6 data without the new chapters) get the built-in default
     * for that field only; nothing stored is changed or removed.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public static function fill(string $section, array $data): array
    {
        $defaults = self::defaults($section);
        foreach (self::fields($section) as $field) {
            if ($field['type'] !== 'list' && ! Arr::has($data, $field['key'])) {
                Arr::set($data, $field['key'], Arr::get($defaults, $field['key']));
            }
        }

        return $data;
    }

    /** @return list<array<string, mixed>> */
    private static function person(string $key, string $group): array
    {
        return [
            ['key' => "{$key}.name", 'label' => 'Nama lengkap', 'type' => 'text', 'required' => true, 'max' => 80, 'group' => $group],
            ['key' => "{$key}.shortName", 'label' => 'Nama panggilan (dipakai di film & sambutan)', 'type' => 'text', 'required' => true, 'max' => 24, 'group' => $group],
            ['key' => "{$key}.parents", 'label' => 'Keterangan orang tua', 'type' => 'text', 'max' => 160, 'group' => $group, 'hint' => 'Contoh: Putra dari Bapak … & Ibu …'],
            ['key' => "{$key}.instagram", 'label' => 'Instagram (tanpa @, opsional)', 'type' => 'instagram', 'max' => 30, 'group' => $group],
            ['key' => "{$key}.photo", 'label' => 'Foto profil (opsional)', 'type' => 'image', 'group' => $group],
        ];
    }

    /** @return list<array<string, mixed>> */
    private static function eventFields(string $id, string $group): array
    {
        return [
            ['key' => "{$id}.title", 'label' => 'Nama acara', 'type' => 'text', 'required' => true, 'max' => 40, 'group' => $group],
            ['key' => "{$id}.startsAt", 'label' => 'Mulai (WIB)', 'type' => 'datetime', 'group' => $group, 'hint' => 'Kosongkan bila belum pasti: tamu melihat "menyusul".'],
            ['key' => "{$id}.endsAt", 'label' => 'Selesai (WIB, opsional)', 'type' => 'datetime', 'group' => $group, 'hint' => 'Jangan diisi bila jam selesai belum pasti.'],
            ['key' => "{$id}.timeNote", 'label' => 'Keterangan waktu (opsional)', 'type' => 'text', 'max' => 40, 'group' => $group, 'hint' => 'Contoh: sampai selesai.'],
            ['key' => "{$id}.place", 'label' => 'Tempat', 'type' => 'text', 'max' => 120, 'group' => $group],
        ];
    }

    /**
     * Throws if stored data no longer satisfies the current schema (e.g. an asset was removed).
     *
     * @param  array<string, mixed>  $data
     */
    public static function assertValid(string $section, array $data): void
    {
        try {
            self::validate($section, self::toForm($section, $data));
        } catch (ValidationException $e) {
            throw ValidationException::withMessages(['content' => 'Versi ini tidak lagi valid: '.collect($e->errors())->flatten()->first()]);
        }
    }
}
