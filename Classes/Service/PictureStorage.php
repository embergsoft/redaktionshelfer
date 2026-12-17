<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Service;

use TYPO3\CMS\Core\Resource\Enum\DuplicationBehavior;
use TYPO3\CMS\Core\Resource\File;
use TYPO3\CMS\Core\Resource\Folder;
use TYPO3\CMS\Core\Resource\StorageRepository;
use TYPO3\CMS\Core\Utility\GeneralUtility;

/** Saves a picture in the file list, with the rights of the backend user. */
final readonly class PictureStorage
{
    private const TYPES = [IMAGETYPE_PNG => 'png', IMAGETYPE_JPEG => 'jpg'];

    public function __construct(private Settings $settings, private StorageRepository $storageRepository) {}

    public function save(string $data, string $name, string $alt, bool $ai): File
    {
        $info = @getimagesizefromstring($data);
        $extension = self::TYPES[$info[2] ?? 0] ?? null;
        if ($extension === null || strlen($data) > 15728640) {
            throw new \RuntimeException('Only PNG or JPEG up to 15 MB', 1766000301);
        }
        $slug = trim((string)preg_replace('/[^a-z0-9]+/', '-', strtr(mb_strtolower($name), ['ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss'])), '-');
        $temporary = GeneralUtility::tempnam('redaktionshelfer_', '.' . $extension);
        file_put_contents($temporary, $data);
        try {
            $file = $this->folder()->addFile($temporary, ($ai ? 'ki-' : '') . (substr($slug, 0, 60) ?: 'bild') . '.' . $extension, DuplicationBehavior::RENAME);
        } finally {
            if (is_file($temporary)) {
                unlink($temporary);
            }
        }
        $metaData = ['alternative' => mb_substr($alt, 0, 1000)];
        if ($ai) {
            $metaData['description'] = 'KI-generiertes Symbolbild / AI generated picture';
        }
        $file->getMetaData()->add($metaData)->save();
        return $file;
    }

    private function folder(): Folder
    {
        [$storageId, $path] = array_pad(explode(':', $this->settings->get('imageFolder') ?: '1:/redaktionshelfer/', 2), 2, '/');
        $storage = $this->storageRepository->getStorageObject((int)$storageId);
        return $storage->hasFolder($path) ? $storage->getFolder($path) : $storage->createFolder(trim($path, '/'));
    }
}
