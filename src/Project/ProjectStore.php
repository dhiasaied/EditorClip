<?php

declare(strict_types=1);

namespace App\Project;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

/** One folder per visitor, one JSON file per project. */
final class ProjectStore
{
    private const MAX_PROJECTS = 60;

    public function __construct(
        private readonly ProjectSchema $schema,
        #[Autowire('%kernel.project_dir%/var/workspaces/%kernel.environment%')]
        private readonly string $directory,
    ) {
    }

    /** @return list<array<string, mixed>> newest first */
    public function all(string $workspace): array
    {
        $projects = [];
        foreach (glob($this->folder($workspace).'/*.json') ?: [] as $path) {
            if ($project = $this->read($path)) {
                $projects[] = $project;
            }
        }
        usort($projects, static fn (array $a, array $b) => $b['updatedAt'] <=> $a['updatedAt']);

        return $projects;
    }

    /** @return array<string, mixed>|null */
    public function find(string $workspace, string $id): ?array
    {
        return $this->read($this->path($workspace, $id));
    }

    /**
     * @param array<array-key, mixed> $input
     *
     * @return array<string, mixed>
     */
    public function create(string $workspace, array $input): array
    {
        if (\count(glob($this->folder($workspace).'/*.json') ?: []) >= self::MAX_PROJECTS) {
            throw new InvalidProject(\sprintf('You already have %d videos. Delete one to make room.', self::MAX_PROJECTS));
        }

        return $this->write($workspace, bin2hex(random_bytes(6)), $input);
    }

    /**
     * @param array<array-key, mixed> $input
     *
     * @return array<string, mixed>|null null when the project does not exist
     */
    public function update(string $workspace, string $id, array $input): ?array
    {
        return is_file($this->path($workspace, $id)) ? $this->write($workspace, $id, $input) : null;
    }

    public function delete(string $workspace, string $id): bool
    {
        $path = $this->path($workspace, $id);

        return is_file($path) && unlink($path);
    }

    /**
     * @param array<array-key, mixed> $input
     *
     * @return array<string, mixed>
     */
    private function write(string $workspace, string $id, array $input): array
    {
        $project = ['id' => $id] + $this->schema->clean($input) + ['updatedAt' => (int) (microtime(true) * 1000)];
        $folder = $this->folder($workspace);
        if (!is_dir($folder) && !@mkdir($folder, 0o775, true) && !is_dir($folder)) {
            throw new \RuntimeException('The workspace folder cannot be created.');
        }
        $json = json_encode($project, \JSON_THROW_ON_ERROR | \JSON_UNESCAPED_UNICODE);
        if (false === file_put_contents($this->path($workspace, $id), $json, \LOCK_EX)) {
            throw new \RuntimeException('The project cannot be saved.');
        }

        return $project;
    }

    /** @return array<string, mixed>|null */
    private function read(string $path): ?array
    {
        if (!is_file($path)) {
            return null;
        }
        $project = json_decode((string) file_get_contents($path), true);

        return \is_array($project) ? $project : null;
    }

    private function path(string $workspace, string $id): string
    {
        if (!preg_match('/^[a-f0-9]{12}$/D', $id)) {
            throw new \InvalidArgumentException('Malformed project id.');
        }

        return $this->folder($workspace).'/'.$id.'.json';
    }

    private function folder(string $workspace): string
    {
        if (!preg_match('/^[a-f0-9]{32}$/D', $workspace)) {
            throw new \InvalidArgumentException('Malformed workspace id.');
        }

        return $this->directory.'/'.$workspace;
    }
}
