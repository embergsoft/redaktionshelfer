<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Controller;

use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use TYPO3\CMS\Backend\Attribute\AsController;
use TYPO3\CMS\Backend\Routing\UriBuilder;
use TYPO3\CMS\Backend\Template\ModuleTemplateFactory;
use TYPO3\CMS\Backend\Utility\BackendUtility;
use TYPO3\CMS\Core\Http\HtmlResponse;
use TYPO3\CMS\Core\Page\PageRenderer;
use TYPO3\CMS\Core\Utility\GeneralUtility;
use Embergsoft\Redaktionshelfer\Service\ModelStorage;
use Embergsoft\Redaktionshelfer\Service\Settings;

/** The window (iframe in a TYPO3 modal). */
#[AsController]
final readonly class WindowController
{
    public function __construct(
        private ModuleTemplateFactory $moduleTemplateFactory,
        private PageRenderer $pageRenderer,
        private UriBuilder $uriBuilder,
        private Settings $settings,
        private ModelStorage $models,
    ) {}

    public function show(ServerRequestInterface $request): ResponseInterface
    {
        if (!$this->settings->may('use')) {
            return new HtmlResponse('Access denied', 403);
        }
        $labels = [];
        foreach ($this->labels() as $key) {
            $labels[$key] = $GLOBALS['LANG']->sL('LLL:EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf:js.' . $key);
        }
        $urls = [];
        foreach (['mails', 'mail', 'photo', 'model', 'save'] as $name) {
            $urls[$name] = (string)$this->uriBuilder->buildUriFromRoute('ajax_redaktionshelfer_' . $name);
        }
        $view = $this->moduleTemplateFactory->create($request);
        $view->setTitle('Redaktionshelfer');
        $this->pageRenderer->addCssFile('EXT:redaktionshelfer/Resources/Public/Css/window.css');
        $this->pageRenderer->loadJavaScriptModule('@embergsoft/redaktionshelfer/window.js');
        $aiPictures = $this->settings->get('aiPictures') === '1';
        $view->assignMultiple([
            'mail' => $this->settings->hasMail() && $this->settings->may('mail'),
            'mailConfigured' => $this->settings->hasMail(),
            'aiPictures' => $aiPictures,
            'config' => json_encode([
                'types' => $this->types((int)($request->getQueryParams()['pid'] ?? 0)),
                'urls' => $urls,
                'labels' => $labels,
                'color' => $this->settings->get('color') ?: '#1a568f',
                'textModel' => $this->models->manifest('text'),
                'pictureModel' => $aiPictures ? $this->models->manifest('picture') : null,
            ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
        ]);
        return $view->renderResponse('Window');
    }

    /** @return list<array{key: string, label: string, keywords: list<string>, prompt: string}> */
    private function types(int $pid): array
    {
        $types = [];
        foreach (BackendUtility::getPagesTSconfig($pid)['tx_redaktionshelfer.']['types.'] ?? [] as $key => $type) {
            if (is_array($type) && trim((string)($type['prompt'] ?? '')) !== '') {
                $key = rtrim((string)$key, '.');
                $types[] = [
                    'key' => $key,
                    'label' => (string)$GLOBALS['LANG']->sL((string)($type['label'] ?? $key)) ?: $key,
                    'keywords' => GeneralUtility::trimExplode(',', mb_strtolower((string)($type['keywords'] ?? $key)), true),
                    'prompt' => (string)$type['prompt'],
                ];
            }
        }
        return $types;
    }

    /** @return string[] all keys "js.*" of the language file, without prefix */
    private function labels(): array
    {
        $file = GeneralUtility::getFileAbsFileName('EXT:redaktionshelfer/Resources/Private/Language/locallang.xlf');
        preg_match_all('/<trans-unit id="js\.([^"]+)"/', (string)file_get_contents($file), $matches);
        return $matches[1];
    }
}
