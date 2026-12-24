<?php

declare(strict_types=1);

namespace App\Project;

/**
 * Turns untrusted input into a clean project: unknown keys are dropped, numbers are
 * brought into range, and anything that cannot be repaired is refused.
 */
final class ProjectSchema
{
    public const RATIOS = ['16:9', '9:16', '1:1', '4:5'];
    public const LOOKS = ['none', 'mono', 'gold', 'dusk', 'mint', 'film', 'punch', 'fade', 'night'];
    public const JOINS = ['dissolve', 'dip', 'wipe', 'slide', 'iris', 'zoom'];
    public const TEXT_STYLES = ['title', 'lower', 'marker', 'serif', 'type', 'stamp', 'hand', 'caption'];

    private const MAX_CLIPS = 300;
    private const MAX_SECONDS = 3600.0;
    private const COLOR = '#[0-9a-f]{6}';

    /** Which sources each row of the timeline accepts. */
    private const ROWS = [
        'text' => 'text',
        'overlay' => 'stock:[a-z]+|sticker:[a-z]+|color:'.self::COLOR.'|media:[a-z0-9-]{8,40}',
        'video' => 'stock:[a-z]+|color:'.self::COLOR.'|media:[a-z0-9-]{8,40}',
        'music' => 'music:[a-z]+|sfx:[a-z]+|media:[a-z0-9-]{8,40}',
        'voice' => 'music:[a-z]+|sfx:[a-z]+|media:[a-z0-9-]{8,40}',
    ];

    /**
     * @param array<array-key, mixed> $input
     *
     * @return array{name: string, ratio: string, clips: list<array<string, mixed>>}
     */
    public function clean(array $input): array
    {
        $name = $this->text($input['name'] ?? '', 80);
        $ratio = $input['ratio'] ?? '16:9';
        if (!\in_array($ratio, self::RATIOS, true)) {
            throw new InvalidProject('This frame format is not supported.');
        }
        $clips = $input['clips'] ?? [];
        if (!\is_array($clips) || !array_is_list($clips)) {
            throw new InvalidProject('The clips could not be read.');
        }
        if (\count($clips) > self::MAX_CLIPS) {
            throw new InvalidProject(\sprintf('A project can hold up to %d clips.', self::MAX_CLIPS));
        }

        $seen = [];
        $cleaned = [];
        foreach ($clips as $clip) {
            if (!\is_array($clip)) {
                throw new InvalidProject('One of the clips could not be read.');
            }
            $clean = $this->clip($clip);
            if (isset($seen[$clean['id']])) {
                throw new InvalidProject('Two clips share the same identifier.');
            }
            $seen[$clean['id']] = true;
            $cleaned[] = $clean;
        }

        return ['name' => '' === $name ? 'Untitled video' : $name, 'ratio' => $ratio, 'clips' => $cleaned];
    }

    /**
     * @param array<array-key, mixed> $clip
     *
     * @return array<string, mixed>
     */
    private function clip(array $clip): array
    {
        $id = $clip['id'] ?? null;
        if (!\is_string($id) || !preg_match('/^[a-z0-9]{4,24}$/D', $id)) {
            throw new InvalidProject('One of the clips has no valid identifier.');
        }
        $row = $clip['row'] ?? null;
        $source = $clip['source'] ?? null;
        if (!\is_string($row) || !isset(self::ROWS[$row]) || !\is_string($source) || !preg_match('/^(?:'.self::ROWS[$row].')$/D', $source)) {
            throw new InvalidProject('One of the clips sits on a row that does not accept it.');
        }

        $length = $this->number($clip, 'length', 5, 0.1, self::MAX_SECONDS);
        $clean = [
            'id' => $id,
            'row' => $row,
            'source' => $source,
            'name' => $this->text($clip['name'] ?? '', 80),
            'start' => $this->number($clip, 'start', 0, 0, self::MAX_SECONDS),
            'length' => $length,
            'offset' => $this->number($clip, 'offset', 0, 0, 36000),
            'speed' => $this->number($clip, 'speed', 1, 0.25, 4),
            'volume' => $this->number($clip, 'volume', 1, 0, 1),
            'fadeIn' => $this->number($clip, 'fadeIn', 0, 0, $length),
            'fadeOut' => $this->number($clip, 'fadeOut', 0, 0, $length),
        ];
        if (\in_array($row, ['music', 'voice'], true)) {
            return $clean;
        }

        $frame = $this->section($clip, 'frame');
        $clean['frame'] = [
            'x' => $this->number($frame, 'x', 0, -1.5, 1.5),
            'y' => $this->number($frame, 'y', 0, -1.5, 1.5),
            'scale' => $this->number($frame, 'scale', 1, 0.05, 5),
            'turn' => $this->number($frame, 'turn', 0, -360, 360),
            'opacity' => $this->number($frame, 'opacity', 1, 0, 1),
            'flip' => true === ($frame['flip'] ?? false),
            'fit' => $this->choice($frame['fit'] ?? null, ['fill', 'fit'], 'fill'),
        ];
        if ('text' === $row) {
            $text = $this->section($clip, 'text');
            $color = $text['color'] ?? null;
            $clean['text'] = [
                'content' => $this->text($text['content'] ?? '', 500, true),
                'style' => $this->choice($text['style'] ?? null, self::TEXT_STYLES, 'title'),
                'color' => \is_string($color) && preg_match('/^'.self::COLOR.'$/D', $color) ? $color : '#ffffff',
            ];

            return $clean;
        }

        $adjust = $this->section($clip, 'adjust');
        $clean['look'] = $this->choice($clip['look'] ?? null, self::LOOKS, 'none');
        $clean['adjust'] = [
            'light' => $this->number($adjust, 'light', 0, -1, 1),
            'contrast' => $this->number($adjust, 'contrast', 0, -1, 1),
            'colour' => $this->number($adjust, 'colour', 0, -1, 1),
            'warmth' => $this->number($adjust, 'warmth', 0, -1, 1),
        ];
        $join = $this->section($clip, 'join');
        $type = $this->choice($join['type'] ?? null, self::JOINS, '');
        $clean['join'] = '' === $type ? null : ['type' => $type, 'length' => $this->number($join, 'length', 0.8, 0.1, 3)];

        return $clean;
    }

    /**
     * @param array<array-key, mixed> $from
     *
     * @return array<array-key, mixed>
     */
    private function section(array $from, string $key): array
    {
        $value = $from[$key] ?? [];

        return \is_array($value) ? $value : [];
    }

    /** @param array<array-key, mixed> $from */
    private function number(array $from, string $key, float $default, float $min, float $max): float
    {
        $value = $from[$key] ?? $default;
        if (!\is_int($value) && !\is_float($value)) {
            throw new InvalidProject(\sprintf('The value "%s" must be a number.', $key));
        }

        return round(max($min, min($max, (float) $value)), 4);
    }

    /** @param list<string> $allowed */
    private function choice(mixed $value, array $allowed, string $default): string
    {
        return \is_string($value) && \in_array($value, $allowed, true) ? $value : $default;
    }

    private function text(mixed $value, int $max, bool $multiline = false): string
    {
        if (!\is_string($value) || !preg_match('//u', $value)) {
            return '';
        }
        $value = preg_replace($multiline ? '/[^\P{C}\n\x{200D}]+/u' : '/\p{Cc}+/u', '', $value) ?? '';

        return \Symfony\Component\String\u($value)->trim()->truncate($max)->toString();
    }
}
