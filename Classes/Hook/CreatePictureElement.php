<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Hook;

use Embergsoft\Redaktionshelfer\Service\Settings;
use Psr\Http\Message\ServerRequestInterface;
use Symfony\Component\DependencyInjection\Attribute\Autoconfigure;
use TYPO3\CMS\Backend\Utility\BackendUtility;
use TYPO3\CMS\Core\DataHandling\DataHandler;
use TYPO3\CMS\Core\Utility\GeneralUtility;
use TYPO3\CMS\Core\Utility\StringUtility;

/**
 * A content element without a file field was saved, and the editor has chosen a picture in the window
 * (hidden fields redaktionshelfer[pictures][<uid>][] = file uid, see ckeditor-button.js):
 * creates an image element after it. An own DataHandler, so that the form stays at the text.
 */
#[Autoconfigure(public: true)]
final class CreatePictureElement
{
    private bool $done = false;

    public function __construct(private readonly Settings $settings) {}

    public function processDatamap_afterAllOperations(DataHandler $dataHandler): void
    {
        $request = $GLOBALS['TYPO3_REQUEST'] ?? null;
        $body = $request instanceof ServerRequestInterface ? $request->getParsedBody() : null;
        $pictures = is_array($body) ? ($body['redaktionshelfer']['pictures'] ?? null) : null;
        if ($this->done || !is_array($pictures) || !$dataHandler->isOuterMostInstance() || !$this->settings->may('use')) {
            return;
        }
        $this->done = true;
        foreach ($pictures as $uid => $files) {
            $uid = (int)($dataHandler->substNEWwithIDs[$uid] ?? $uid);
            $record = $uid > 0 ? BackendUtility::getRecord('tt_content', $uid) : null;
            if ($record === null) {
                continue; // the text could not be saved
            }
            foreach (array_reverse((array)$files) as $file) { // each one directly after the text
                $this->create($record, (int)$file, $dataHandler);
            }
        }
    }

    private function create(array $record, int $file, DataHandler $parent): void
    {
        $element = StringUtility::getUniqueId('NEW');
        $reference = StringUtility::getUniqueId('NEW');
        $fields = ['pid' => -(int)$record['uid'], 'CType' => 'image', 'image' => $reference];
        foreach (['colPos', 'sys_language_uid', 'tx_container_parent'] as $field) {
            if (isset($GLOBALS['TCA']['tt_content']['columns'][$field], $record[$field])) {
                $fields[$field] = $record[$field];
            }
        }
        $dataHandler = GeneralUtility::makeInstance(DataHandler::class);
        $dataHandler->start([
            'tt_content' => [$element => $fields],
            'sys_file_reference' => [$reference => ['uid_local' => $file, 'pid' => (int)$record['pid']]],
        ], [], $parent->BE_USER);
        $dataHandler->process_datamap();
        $dataHandler->printLogErrorMessages();
    }
}
