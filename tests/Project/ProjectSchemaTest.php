<?php

declare(strict_types=1);

namespace App\Tests\Project;

use App\Project\InvalidProject;
use App\Project\ProjectSchema;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ProjectSchemaTest extends TestCase
{
    /** @param array<string, mixed> $clip */
    private static function project(array $clip = []): array
    {
        return ['name' => 'Film', 'ratio' => '16:9', 'clips' => [$clip + ['id' => 'abcd', 'row' => 'video', 'source' => 'stock:dunes', 'start' => 0, 'length' => 4]]];
    }

    public function testDefaultsFillWhatIsMissing(): void
    {
        $project = (new ProjectSchema())->clean([]);

        self::assertSame(['name' => 'Untitled video', 'ratio' => '16:9', 'clips' => []], $project);
    }

    public function testNumbersAreBroughtIntoRangeAndUnknownKeysAreDropped(): void
    {
        $clip = (new ProjectSchema())->clean(self::project(['speed' => 90, 'volume' => -3, 'adjust' => ['light' => 7], 'evil' => '<script>', 'look' => 'nope']))['clips'][0];

        self::assertSame(4.0, $clip['speed']);
        self::assertSame(0.0, $clip['volume']);
        self::assertSame(1.0, $clip['adjust']['light']);
        self::assertSame('none', $clip['look']);
        self::assertArrayNotHasKey('evil', $clip);
    }

    public function testAnUnknownTransitionIsRemoved(): void
    {
        $schema = new ProjectSchema();

        self::assertNull($schema->clean(self::project(['join' => ['type' => 'explode']]))['clips'][0]['join']);
        self::assertSame(['type' => 'iris', 'length' => 0.8], $schema->clean(self::project(['join' => ['type' => 'iris']]))['clips'][0]['join']);
    }

    public function testTextKeepsLineBreaksAndEmojiButLosesControlCharacters(): void
    {
        $clip = (new ProjectSchema())->clean(self::project(['row' => 'text', 'source' => 'text', 'text' => ['content' => "One\nTwo\u{0007} 👩‍🍳", 'color' => 'red']]))['clips'][0];

        self::assertSame("One\nTwo 👩‍🍳", $clip['text']['content']);
        self::assertSame('#ffffff', $clip['text']['color']);
    }

    /** @param array<string, mixed> $input */
    #[DataProvider('refused')]
    public function testBrokenProjectsAreRefused(array $input): void
    {
        $this->expectException(InvalidProject::class);
        (new ProjectSchema())->clean($input);
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function refused(): iterable
    {
        yield 'unknown frame' => [['ratio' => '21:9']];
        yield 'clips not a list' => [['clips' => ['a' => []]]];
        yield 'clip not an object' => [['clips' => ['x']]];
        yield 'bad identifier' => [self::project(['id' => '../../etc'])];
        yield 'music on the video row' => [self::project(['source' => 'music:paper'])];
        yield 'path as source' => [self::project(['source' => 'media:../../secret'])];
        yield 'text as number' => [self::project(['start' => '12'])];
        yield 'same identifier twice' => [['clips' => [...self::project()['clips'], ...self::project()['clips']]]];
        yield 'too many clips' => [['clips' => array_fill(0, 301, [])]];
    }

    /** The browser and the server each hold these lists; they have to agree. */
    public function testListsMatchTheFrontEnd(): void
    {
        $keys = static function (string $file, string $constant): array {
            $js = (string) file_get_contents(\dirname(__DIR__, 2).'/assets/js/engine/'.$file);
            self::assertSame(1, preg_match('/export const '.$constant.' = \{\n(.*?)\n\};/s', $js, $block), $constant);
            preg_match_all('/^    (\w+)(?::|\()/m', $block[1], $found);

            return $found[1];
        };

        self::assertEqualsCanonicalizing(ProjectSchema::LOOKS, $keys('looks.js', 'LOOKS'));
        self::assertEqualsCanonicalizing(ProjectSchema::JOINS, $keys('joins.js', 'JOINS'));
        self::assertEqualsCanonicalizing(ProjectSchema::TEXT_STYLES, $keys('text.js', 'TEXT_STYLES'));
    }

    public function testEveryTemplateIsAValidProject(): void
    {
        $templates = json_decode((string) file_get_contents(\dirname(__DIR__, 2).'/data/templates.json'), true, flags: \JSON_THROW_ON_ERROR);

        self::assertCount(6, $templates);
        foreach ($templates as $template) {
            self::assertCount(\count($template['clips']), (new ProjectSchema())->clean($template)['clips'], $template['slug']);
        }
    }
}
