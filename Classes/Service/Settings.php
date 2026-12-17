<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Service;

use TYPO3\CMS\Core\Authentication\BackendUserAuthentication;
use TYPO3\CMS\Core\Configuration\ExtensionConfiguration;
use TYPO3\CMS\Core\Core\Environment;
use TYPO3\CMS\Core\Utility\GeneralUtility;

/** Extension configuration and permissions. */
final class Settings
{
    private ?array $values = null;

    public function __construct(private readonly ExtensionConfiguration $extensionConfiguration) {}

    public function get(string $key): string
    {
        try {
            $this->values ??= (array)$this->extensionConfiguration->get('redaktionshelfer');
        } catch (\Throwable) {
            $this->values = [];
        }
        return trim((string)($this->values[$key] ?? ''));
    }

    public function isEnabled(): bool
    {
        return $this->get('enabled') !== '0';
    }

    public function imapPassword(): string
    {
        return (string)(getenv('REDAKTIONSHELFER_IMAP_PASSWORD') ?: $this->get('imapPassword'));
    }

    public function hasMail(): bool
    {
        return $this->get('imapHost') !== '' && $this->get('imapUser') !== '';
    }

    /** @return string[] lower case, "name@example.com" or "@example.com" */
    public function allowedSenders(): array
    {
        return GeneralUtility::trimExplode(',', mb_strtolower($this->get('allowedSenders')), true);
    }

    public function modelPath(): string
    {
        return rtrim($this->get('modelPath') ?: Environment::getVarPath() . '/redaktionshelfer', '/');
    }

    public function may(string $permission): bool
    {
        $user = $GLOBALS['BE_USER'] ?? null;
        return $this->isEnabled() && $user instanceof BackendUserAuthentication
            && ($user->isAdmin() || $user->check('custom_options', 'redaktionshelfer:' . $permission));
    }
}
