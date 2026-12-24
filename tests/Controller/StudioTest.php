<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Http\Workspace;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Filesystem\Filesystem;

final class StudioTest extends WebTestCase
{
    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = static::createClient();
    }

    protected function tearDown(): void
    {
        (new Filesystem())->remove(static::getContainer()->getParameter('kernel.project_dir').'/var/workspaces/test');
        parent::tearDown();
    }

    /** @param array<string, mixed>|null $body */
    private function call(string $method, string $path, ?array $body = null, string $header = 'studio'): ?array
    {
        $this->client->request($method, '/api/projects'.$path, server: ['HTTP_X_EDITORCLIP' => $header, 'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], content: null === $body ? null : json_encode((object) $body, \JSON_THROW_ON_ERROR));

        return json_decode((string) $this->client->getResponse()->getContent(), true);
    }

    public function testHomeRendersWithSecurityHeaders(): void
    {
        $this->client->request('GET', '/');

        self::assertResponseIsSuccessful();
        self::assertSelectorExists('canvas#scene');
        self::assertSelectorCount(6, 'button[data-template]');
        $policy = (string) $this->client->getResponse()->headers->get('Content-Security-Policy');
        self::assertStringContainsString("script-src 'self' 'nonce-", $policy);
        self::assertStringNotContainsString('unsafe', $policy);
        self::assertResponseHeaderSame('X-Content-Type-Options', 'nosniff');
        self::assertResponseHeaderSame('X-Frame-Options', 'DENY');
    }

    public function testAProjectLivesFromTemplateToDeletion(): void
    {
        $project = $this->call('POST', '', ['template' => 'weekend']);
        self::assertResponseStatusCodeSame(201);
        self::assertMatchesRegularExpression('/^[a-f0-9]{12}$/', $project['id']);
        $cookie = $this->client->getCookieJar()->get(Workspace::COOKIE);
        self::assertTrue($cookie?->isHttpOnly());

        $saved = $this->call('PUT', '/'.$project['id'], ['name' => 'Renamed'] + $project);
        self::assertSame('Renamed', $saved['name']);
        self::assertSame($saved, $this->call('GET', '/'.$project['id']));
        self::assertCount(1, $this->call('GET', ''));

        $this->client->request('GET', '/edit/'.$project['id']);
        self::assertResponseIsSuccessful();

        $this->call('DELETE', '/'.$project['id']);
        self::assertResponseStatusCodeSame(204);
        $this->call('GET', '/'.$project['id']);
        self::assertResponseStatusCodeSame(404);
    }

    public function testProjectsAreInvisibleToOtherVisitors(): void
    {
        $id = $this->call('POST', '', ['name' => 'Private'])['id'];
        $this->client->getCookieJar()->clear();

        self::assertSame([], $this->call('GET', ''));
        $this->call('GET', '/'.$id);
        self::assertResponseStatusCodeSame(404);
        $this->client->request('GET', '/edit/'.$id);
        self::assertResponseStatusCodeSame(404);
    }

    public function testWritesNeedTheHeaderOnlyThisSiteCanSend(): void
    {
        $this->call('POST', '', [], 'other');
        self::assertResponseStatusCodeSame(403);
        $this->call('DELETE', '/aaaaaaaaaaaa', null, '');
        self::assertResponseStatusCodeSame(403);
    }

    public function testBadInputIsExplained(): void
    {
        $answer = $this->call('POST', '', ['ratio' => '3:1']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame('This frame format is not supported.', $answer['detail']);

        $this->call('POST', '', ['template' => 'nothing']);
        self::assertResponseStatusCodeSame(404);

        $this->call('POST', '', ['name' => str_repeat('a', 512_001)]);
        self::assertResponseStatusCodeSame(413);

        $this->client->request('POST', '/api/projects', server: ['HTTP_X_EDITORCLIP' => 'studio', 'CONTENT_TYPE' => 'application/json'], content: '{broken');
        self::assertResponseStatusCodeSame(400);
    }
}
