<?php

namespace Tests\Support;

use Illuminate\Http\UploadedFile;
use RuntimeException;
use Symfony\Component\Process\Process;

/**
 * Synthetic media generated with ffmpeg (sine tones and test patterns), cached per machine.
 * Never contains real voices or faces.
 */
trait MediaFixtures
{
    /** @var array<string, list<string>> ffmpeg arguments per fixture (output path appended) */
    private const MEDIA = [
        'audio.webm' => ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-ac', '1', '-c:a', 'libopus', '-b:a', '32k'],
        'audio.ogg' => ['-f', 'lavfi', '-i', 'sine=frequency=520:duration=3', '-ac', '1', '-c:a', 'libopus', '-b:a', '32k'],
        'audio.m4a' => ['-f', 'lavfi', '-i', 'sine=frequency=600:duration=3', '-ac', '1', '-c:a', 'aac', '-b:a', '32k'],
        'audio-nodur.webm' => ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-ac', '1', '-c:a', 'libopus', '-b:a', '32k', '-live', '1'],
        'audio-long.webm' => ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=12', '-ac', '1', '-c:a', 'libopus', '-b:a', '16k'],
        'audio-over-limit.webm' => ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=10.2', '-ac', '1', '-c:a', 'libopus', '-b:a', '16k'],
        'audio-big-500k.webm' => ['-f', 'lavfi', '-i', 'anoisesrc=d=9.5:c=white', '-ac', '2', '-c:a', 'libopus', '-b:a', '510k', '-vbr', 'off'],
        'photo.png' => ['-f', 'lavfi', '-i', 'color=c=pink:size=320x240', '-frames:v', '1'],
        'photo-big.png' => ['-f', 'lavfi', '-i', 'color=c=skyblue:size=400x300', '-frames:v', '1'],
        'photo-tiny.png' => ['-f', 'lavfi', '-i', 'color=c=pink:size=120x90', '-frames:v', '1'],
        'video.webm' => ['-f', 'lavfi', '-i', 'testsrc=size=640x480:rate=24:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libvpx', '-b:v', '300k', '-c:a', 'libopus', '-b:a', '32k', '-shortest'],
        'video.mp4' => ['-f', 'lavfi', '-i', 'testsrc=size=640x480:rate=24:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-profile:v', 'baseline', '-pix_fmt', 'yuv420p', '-b:v', '300k', '-c:a', 'aac', '-b:a', '32k', '-shortest', '-movflags', '+faststart'],
        'video-small.webm' => ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=1', '-c:v', 'libvpx', '-b:v', '50k', '-an'],
        'video-over-limit.webm' => ['-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=24:duration=5.25', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5.25', '-c:v', 'libvpx', '-b:v', '100k', '-c:a', 'libopus', '-b:a', '24k', '-shortest'],
        'video-big-2m.webm' => ['-f', 'lavfi', '-i', 'testsrc2=size=640x480:rate=24:duration=4', '-f', 'lavfi', '-i', 'anoisesrc=d=4', '-vf', 'noise=alls=80:allf=t', '-c:v', 'libvpx', '-b:v', '5M', '-minrate', '5M', '-c:a', 'libopus', '-b:a', '64k', '-shortest'],
        'video-1080-with-audio.webm' => ['-f', 'lavfi', '-i', 'color=c=blue:size=1920x1080:rate=10:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libvpx', '-b:v', '200k', '-c:a', 'libopus', '-b:a', '24k', '-shortest'],
    ];

    protected function mediaFixture(string $name): string
    {
        $dir = storage_path('framework/testing/media-fixtures');
        $path = "{$dir}/{$name}";
        if (is_file($path)) {
            return $path;
        }
        is_dir($dir) || mkdir($dir, 0700, true);

        if ($name === 'corrupt.webm') {
            file_put_contents($path, substr((string) file_get_contents($this->mediaFixture('video.webm')), 0, 1500));
        } elseif ($name === 'not-media.webm') {
            file_put_contents($path, "<?php echo 'bukan rekaman'; ?>\n");
        } elseif ($name === 'image.webm') {
            file_put_contents($path, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
        } else {
            $process = new Process(['ffmpeg', '-v', 'error', '-y', ...self::MEDIA[$name], $path]);
            $process->setTimeout(60)->run();
            if (! $process->isSuccessful()) {
                throw new RuntimeException("ffmpeg could not create {$name}: ".$process->getErrorOutput());
            }
        }

        return $path;
    }

    /** Upload with a hostile client file name and MIME type: the server must ignore both. */
    protected function mediaUpload(string $name, string $clientName = '../../../etc/passwd.webm', string $clientMime = 'text/html'): UploadedFile
    {
        $copy = tempnam(sys_get_temp_dir(), 'jbmedia');
        copy($this->mediaFixture($name), $copy);

        return new UploadedFile($copy, $clientName, $clientMime, null, true);
    }

    protected function requiresFfmpeg(): void
    {
        $process = new Process(['ffmpeg', '-version']);
        $process->run();
        if (! $process->isSuccessful()) {
            $this->markTestSkipped('ffmpeg/ffprobe not installed in this environment.');
        }
    }
}
