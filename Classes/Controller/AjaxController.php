<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Controller;

use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Message\UploadedFileInterface;
use Psr\Log\LoggerInterface;
use TYPO3\CMS\Backend\Attribute\AsController;
use TYPO3\CMS\Core\Http\JsonResponse;
use TYPO3\CMS\Core\Http\Response;
use Embergsoft\Redaktionshelfer\Mail\ImapException;
use Embergsoft\Redaktionshelfer\Mail\Mailbox;
use Embergsoft\Redaktionshelfer\Service\ModelStorage;
use Embergsoft\Redaktionshelfer\Service\PictureStorage;
use Embergsoft\Redaktionshelfer\Service\Settings;

#[AsController]
final readonly class AjaxController
{
    private const MAX_PART = 16777216;

    public function __construct(
        private Settings $settings,
        private Mailbox $mailbox,
        private ModelStorage $models,
        private PictureStorage $pictures,
        private LoggerInterface $logger,
    ) {}

    public function mails(): ResponseInterface
    {
        return $this->mailAnswer(fn(): array => [
            'mails' => $this->mailbox->latest(),
            'noSenders' => $this->settings->allowedSenders() === [],
        ]);
    }

    public function mail(ServerRequestInterface $request): ResponseInterface
    {
        return $this->mailAnswer(function () use ($request): ?array {
            $mail = $this->mailbox->read((int)($request->getQueryParams()['uid'] ?? 0));
            return $mail === null ? null : [
                'subject' => $mail->subject,
                'text' => mb_substr($mail->text, 0, 12000),
                'photos' => array_map(static fn(array $p): array => ['name' => $p['name'], 'bytes' => strlen($p['data'])], $mail->pictures),
            ];
        });
    }

    public function photo(ServerRequestInterface $request): ResponseInterface
    {
        $query = $request->getQueryParams();
        return $this->mailAnswer(function () use ($query): ?ResponseInterface {
            $photo = $this->mailbox->read((int)($query['uid'] ?? 0))?->pictures[(int)($query['index'] ?? 0)] ?? null;
            return $photo === null ? null : $this->binary($photo['data'], $photo['mime']);
        });
    }

    /** One part of a model file. Small parts: no timeouts, an interrupted download goes on. */
    public function model(ServerRequestInterface $request): ResponseInterface
    {
        if (!$this->settings->may('use')) {
            return new JsonResponse(['error' => 'Access denied'], 403);
        }
        $query = $request->getQueryParams();
        $file = $this->models->file((string)($query['model'] ?? ''), (string)($query['file'] ?? ''));
        if ($file === null || !is_file($file)) {
            return new JsonResponse(['error' => 'Not found'], 404);
        }
        $offset = max(0, (int)($query['offset'] ?? 0));
        return $this->binary((string)file_get_contents($file, false, null, $offset, self::MAX_PART), 'application/octet-stream');
    }

    public function save(ServerRequestInterface $request): ResponseInterface
    {
        if (!$this->settings->may('use')) {
            return new JsonResponse(['error' => 'Access denied'], 403);
        }
        $upload = $request->getUploadedFiles()['picture'] ?? null;
        $body = (array)$request->getParsedBody();
        $alt = trim((string)($body['alt'] ?? ''));
        if (!$upload instanceof UploadedFileInterface || $upload->getError() !== UPLOAD_ERR_OK || $alt === '') {
            return new JsonResponse(['error' => 'Picture or alternative text missing'], 400);
        }
        try {
            $file = $this->pictures->save((string)$upload->getStream(), (string)($body['name'] ?? ''), $alt, ($body['kind'] ?? '') === 'ai');
            return new JsonResponse(['file' => $file->getCombinedIdentifier(), 'uid' => $file->getUid(), 'name' => $file->getName()]);
        } catch (\Throwable $e) {
            $this->logger->error('Picture could not be saved', ['exception' => $e]);
            return new JsonResponse(['error' => $e->getMessage()], 500);
        }
    }

    private function mailAnswer(\Closure $answer): ResponseInterface
    {
        if (!$this->settings->may('mail') || !$this->settings->may('use') || !$this->settings->hasMail()) {
            return new JsonResponse(['error' => 'Access denied'], 403);
        }
        try {
            $result = $answer();
            return match (true) {
                $result === null => new JsonResponse(['error' => 'Not found'], 404),
                $result instanceof ResponseInterface => $result,
                default => new JsonResponse($result),
            };
        } catch (ImapException $e) {
            $this->logger->warning('Mailbox could not be read', ['exception' => $e]);
            return new JsonResponse(['error' => $e->getMessage()], 502);
        }
    }

    private function binary(string $data, string $type): ResponseInterface
    {
        $response = new Response('php://temp', 200, ['Content-Type' => $type, 'Content-Length' => (string)strlen($data), 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
        $response->getBody()->write($data);
        return $response;
    }
}
