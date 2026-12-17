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
            'label' => $GLOBALS['LANG']->sL('LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:button'),
        ];
        $event->setConfiguration($configuration);
    }
}
