<?php

namespace App\Content;

use App\Models\ContentRevision;
use App\Models\ContentSection;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Draft / publish / rollback of invitation content. Every write locks the section row and checks the
 * optimistic lock_version the admin loaded, so two admins can never silently overwrite each other or
 * publish a draft they did not see. Published revisions are never edited; a rollback publishes a copy.
 */
class ContentStore
{
    private const CACHE_KEY = 'content:published';

    /** @param  array<string, mixed>  $input */
    public function saveDraft(User $admin, string $section, array $input, int $lockVersion): ContentSection
    {
        $data = ContentSchema::validate($section, $input);

        return DB::transaction(function () use ($admin, $section, $data, $lockVersion) {
            $row = $this->lock($section, $lockVersion);
            $draft = $row->draft_revision_id ? ContentRevision::find($row->draft_revision_id) : null;
            if ($draft === null) {
                $draft = (new ContentRevision)->forceFill(['section' => $section, 'version' => $this->nextVersion($section), 'state' => 'draft', 'author_id' => $admin->id]);
            }
            $draft->forceFill(['data' => $data, 'author_id' => $admin->id])->save();
            $row->forceFill(['draft_revision_id' => $draft->id])->save();
            Audit::record('admin.content_draft_saved', $admin, null, ['section' => $section, 'version' => $draft->version]);

            return $this->bump($row);
        });
    }

    public function discardDraft(User $admin, string $section, int $lockVersion): ContentSection
    {
        return DB::transaction(function () use ($admin, $section, $lockVersion) {
            $row = $this->lock($section, $lockVersion);
            $draft = $row->draft_revision_id ? ContentRevision::find($row->draft_revision_id) : null;
            if ($draft !== null) {
                $draft->forceFill(['state' => 'discarded'])->save();
                $row->forceFill(['draft_revision_id' => null])->save();
                Audit::record('admin.content_draft_discarded', $admin, null, ['section' => $section, 'version' => $draft->version]);
            }

            return $this->bump($row);
        });
    }

    public function publish(User $admin, string $section, int $lockVersion): ContentSection
    {
        return DB::transaction(function () use ($admin, $section, $lockVersion) {
            $row = $this->lock($section, $lockVersion);
            $draft = $row->draft_revision_id ? ContentRevision::find($row->draft_revision_id) : null;
            if ($draft === null) {
                throw ValidationException::withMessages(['content' => 'Tidak ada draf untuk dipublikasikan.']);
            }
            ContentSchema::assertValid($section, $draft->data);
            $this->makePublished($row, $draft, $admin);
            Audit::record('admin.content_published', $admin, null, ['section' => $section, 'version' => $draft->version]);

            return $this->bump($row);
        });
    }

    /** Rollback: publishes a new revision with the data of an older one. The current draft is kept. */
    public function restore(User $admin, string $section, ContentRevision $source, int $lockVersion): ContentSection
    {
        return DB::transaction(function () use ($admin, $section, $source, $lockVersion) {
            $row = $this->lock($section, $lockVersion);
            if ($source->section !== $section || ! in_array($source->state, ['published', 'archived'], true)) {
                throw ValidationException::withMessages(['content' => 'Hanya versi yang pernah dipublikasikan yang bisa dipulihkan.']);
            }
            ContentSchema::assertValid($section, $source->data);
            $copy = (new ContentRevision)->forceFill([
                'section' => $section, 'version' => $this->nextVersion($section), 'state' => 'draft', 'data' => $source->data,
                'restored_from' => $source->version, 'author_id' => $admin->id,
            ]);
            $copy->save();
            $this->makePublished($row, $copy, $admin);
            Audit::record('admin.content_restored', $admin, null, ['section' => $section, 'from_version' => $source->version, 'version' => $copy->version]);

            return $this->bump($row);
        });
    }

    /**
     * What the game receives: published sections only (unpublished ones keep the game's built-in content),
     * or, in preview, each section's draft over its published version. Cached until the next publish.
     *
     * @return array{content: array<string, mixed>, assets: list<string>, etag: string}
     */
    public static function payload(bool $preview = false): array
    {
        $build = function () use ($preview) {
            $content = [];
            $assets = [];
            $rows = ContentSection::with(['published', 'draft'])->get()->keyBy('key');
            foreach (array_keys(ContentSchema::SECTIONS) as $section) {
                $row = $rows[$section] ?? null;
                $revision = $row === null ? null : ($preview ? ($row->draft ?? $row->published) : $row->published);
                if ($revision === null) {
                    continue;
                }
                $content += ContentSchema::toGame($section, $revision->data);
                $assets = [...$assets, ...ContentSchema::assetIds($section, $revision->data)];
            }
            $content['preview'] = $preview;

            return ['content' => $content, 'assets' => array_values(array_unique($assets)), 'etag' => sha1((string) json_encode($content))];
        };

        return $preview ? $build() : Cache::rememberForever(self::CACHE_KEY, $build);
    }

    public static function forgetCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    /** A short-lived bearer token for the admin's preview cookie; only its hash is stored. */
    public static function issuePreviewToken(User $admin): string
    {
        $token = Str::random(48);
        Cache::put('content:preview:'.hash('sha256', $token), $admin->id, now()->addMinutes((int) config('wedding.content.preview_minutes')));

        return $token;
    }

    /** True for a live token whose admin still exists and is an admin. */
    public static function previewAllowed(?string $token): bool
    {
        if (! is_string($token) || strlen($token) !== 48) {
            return false;
        }
        $adminId = Cache::get('content:preview:'.hash('sha256', $token));
        $admin = is_int($adminId) ? User::find($adminId) : null;

        return $admin instanceof User && $admin->isAdmin();
    }

    private function makePublished(ContentSection $row, ContentRevision $revision, User $admin): void
    {
        if ($row->published_revision_id) {
            ContentRevision::whereKey($row->published_revision_id)->update(['state' => 'archived']);
        }
        $revision->forceFill(['state' => 'published', 'published_by' => $admin->id, 'published_at' => now()])->save();
        $updates = ['published_revision_id' => $revision->id];
        if ($row->draft_revision_id === $revision->id) {
            $updates['draft_revision_id'] = null;
        }
        $row->forceFill($updates)->save();
        // After commit, so no request caches content from a transaction that rolled back.
        DB::afterCommit(fn () => self::forgetCache());
    }

    private function lock(string $section, int $lockVersion): ContentSection
    {
        $row = ContentSection::whereKey($section)->lockForUpdate()->firstOrFail();
        if ($row->lock_version !== $lockVersion) {
            throw ValidationException::withMessages(['lockVersion' => 'Konten ini baru saja diubah admin lain. Muat ulang halaman agar tidak menimpa perubahannya.']);
        }

        return $row;
    }

    private function bump(ContentSection $row): ContentSection
    {
        $row->forceFill(['lock_version' => $row->lock_version + 1, 'updated_at' => now()])->save();

        return $row;
    }

    private function nextVersion(string $section): int
    {
        return (int) ContentRevision::where('section', $section)->max('version') + 1;
    }
}
