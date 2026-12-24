<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\Workspace;
use App\Project\InvalidProject;
use App\Project\ProjectStore;
use App\Project\Templates;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/projects', name: 'api_projects_', format: 'json')]
final class ProjectApiController extends AbstractController
{
    private const MAX_BYTES = 512_000;
    private const ID = '[a-f0-9]{12}';

    public function __construct(private readonly ProjectStore $projects, private readonly Templates $templates)
    {
    }

    #[Route('', name: 'list', methods: ['GET'])]
    public function list(Request $request): JsonResponse
    {
        $workspace = Workspace::id($request);

        return $this->json($workspace ? $this->projects->all($workspace) : []);
    }

    /** Creates a project from a template, from a full document, or empty. */
    #[Route('', name: 'create', methods: ['POST'])]
    public function create(Request $request): JsonResponse
    {
        $input = $this->input($request);
        if (isset($input['template'])) {
            $input = \is_string($input['template']) ? $this->templates->find($input['template']) : null;
            if (!$input) {
                throw new HttpException(404, 'This template does not exist.');
            }
        }

        $workspace = Workspace::id($request) ?? Workspace::newId();
        $response = $this->saving(fn () => $this->projects->create($workspace, $input), 201);
        $response->headers->setCookie(Workspace::cookie($workspace, $request));

        return $response;
    }

    #[Route('/{id}', name: 'show', requirements: ['id' => self::ID], methods: ['GET'])]
    public function show(Request $request, string $id): JsonResponse
    {
        return $this->json($this->projects->find($this->workspace($request), $id) ?? throw $this->missing());
    }

    #[Route('/{id}', name: 'update', requirements: ['id' => self::ID], methods: ['PUT'])]
    public function update(Request $request, string $id): JsonResponse
    {
        $input = $this->input($request);
        $workspace = $this->workspace($request);

        return $this->saving(fn () => $this->projects->update($workspace, $id, $input) ?? throw $this->missing());
    }

    #[Route('/{id}', name: 'delete', requirements: ['id' => self::ID], methods: ['DELETE'])]
    public function delete(Request $request, string $id): JsonResponse
    {
        $this->guard($request);
        if (!$this->projects->delete($this->workspace($request), $id)) {
            throw $this->missing();
        }

        return new JsonResponse(null, 204);
    }

    /** @return array<array-key, mixed> */
    private function input(Request $request): array
    {
        $this->guard($request);
        if (\strlen($request->getContent()) > self::MAX_BYTES) {
            throw new HttpException(413, 'This project is too large to save.');
        }

        return $request->toArray();
    }

    /** Browsers only let same-origin pages send this header, so another site cannot forge a write. */
    private function guard(Request $request): void
    {
        if ('studio' !== $request->headers->get('X-EditorClip')) {
            throw new HttpException(403, 'This request did not come from EditorClip.');
        }
    }

    private function workspace(Request $request): string
    {
        return Workspace::id($request) ?? throw $this->missing();
    }

    private function missing(): HttpException
    {
        return new HttpException(404, 'This video does not exist in this browser.');
    }

    /** @param callable(): array<string, mixed> $work */
    private function saving(callable $work, int $status = 200): JsonResponse
    {
        try {
            return $this->json($work(), $status);
        } catch (InvalidProject $e) {
            return $this->json(['detail' => $e->getMessage()], 422);
        }
    }
}
