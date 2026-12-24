<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\Workspace;
use App\Project\ProjectStore;
use App\Project\Templates;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/** The home page and the editor share one page, so the 3D scene never reloads between them. */
final class StudioController extends AbstractController
{
    public function __construct(private readonly ProjectStore $projects, private readonly Templates $templates)
    {
    }

    #[Route('/', name: 'home', methods: ['GET'])]
    public function home(Request $request): Response
    {
        return $this->studio($request, null);
    }

    #[Route('/edit/{id}', name: 'edit', requirements: ['id' => '[a-f0-9]{12}'], methods: ['GET'])]
    public function edit(Request $request, string $id): Response
    {
        $workspace = Workspace::id($request);
        $project = $workspace ? $this->projects->find($workspace, $id) : null;
        if (!$project) {
            throw $this->createNotFoundException('This video does not exist in this browser.');
        }

        return $this->studio($request, $project);
    }

    /** @param array<string, mixed>|null $project */
    private function studio(Request $request, ?array $project): Response
    {
        $workspace = Workspace::id($request);

        $response = $this->render('studio.html.twig', [
            'project' => $project,
            'templates' => $this->templates->all(),
            'projects' => $workspace ? $this->projects->all($workspace) : [],
        ]);
        $response->headers->set('Cache-Control', 'private, no-store');

        return $response;
    }
}
