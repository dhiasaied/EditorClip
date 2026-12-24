<?php

declare(strict_types=1);

namespace App\Project;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

/** The ready-made edits of data/templates.json. */
final class Templates
{
    /** @var list<array<string, mixed>>|null */
    private ?array $templates = null;

    public function __construct(
        #[Autowire('%kernel.project_dir%/data/templates.json')]
        private readonly string $file,
    ) {
    }

    /** @return list<array<string, mixed>> */
    public function all(): array
    {
        return $this->templates ??= json_decode((string) file_get_contents($this->file), true, 32, \JSON_THROW_ON_ERROR);
    }

    /** @return array<string, mixed>|null */
    public function find(string $slug): ?array
    {
        foreach ($this->all() as $template) {
            if ($template['slug'] === $slug) {
                return $template;
            }
        }

        return null;
    }
}
