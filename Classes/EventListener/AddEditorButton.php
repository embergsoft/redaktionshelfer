<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\EventListener;

use TYPO3\CMS\Backend\Routing\UriBuilder;
use TYPO3\CMS\Core\Attribute\AsEventListener;
use TYPO3\CMS\RteCKEditor\Form\Element\Event\AfterPrepareConfigurationForEditorEvent;
use Embergsoft\Redaktionshelfer\Service\Settings;

/**
 * Adds the button to every CKEditor, whatever RTE preset is used. No preset is changed:
 * extension switched off or removed = button gone, nothing left behind.
 */
#[AsEventListener('redaktionshelfer/add-editor-button')]
final readonly class AddEditorButton
{
    public function __construct(private Settings $settings, private UriBuilder $uriBuilder) {}

    public function __invoke(AfterPrepareConfigurationForEditorEvent $event): void
    {
        $configuration = $event->getConfiguration();
        if (!$this->settings->may('use') || !empty($configuration['readOnly'])) {
            return;
        }
        $data = $event->getData();
        $configuration['importModules'][] = ['module' => '@embergsoft/redaktionshelfer/ckeditor-button.js', 'exports' => ['Redaktionshelfer']];
        $toolbar = $configuration['toolbar'] ?? [];
        if (array_is_list($toolbar)) {
            $toolbar = ['items' => $toolbar];
        }
        $toolbar['items'] = [...($toolbar['items'] ?? []), '|', 'redaktionshelfer'];
        $configuration['toolbar'] = $toolbar;
        $configuration['redaktionshelfer'] = [
            'url' => (string)$this->uriBuilder->buildUriFromRoute('redaktionshelfer_window', ['pid' => (int)($data['effectivePid'] ?? 0)]),
            'label' => $this->label('button'),
            'record' => $this->record($data),
            'labels' => [
                'attached' => $this->label('picture.attached'),
                'element' => $this->label('picture.element'),
                'onlySaved' => $this->label('picture.onlySaved'),
                'remove' => $this->label('picture.remove'),
            ],
        ];
        $event->setConfiguration($configuration);
    }

    /** The record in the form: decides where a picture goes (ckeditor-button.js, CreatePictureElement). */
    private function record(array $data): array
    {
        $parent = $data['databaseRow']['l18n_parent'] ?? 0;
        return [
            'table' => (string)($data['tableName'] ?? ''),
            'uid' => (string)($data['databaseRow']['uid'] ?? ''),
            'translated' => (int)(is_array($parent) ? reset($parent) : $parent) > 0,
        ];
    }

    private function label(string $key): string
    {
        return $GLOBALS['LANG']->sL('LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:' . $key);
    }
}
