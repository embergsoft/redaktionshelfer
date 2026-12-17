<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Service;

use TYPO3\CMS\Core\Http\RequestFactory;
use TYPO3\CMS\Core\Utility\GeneralUtility;

/**
 * AI models on the own server: download (fixed version, checksums), preparation for the
 * browser, delivery in parts, removal. The folder is not public; parts are only given to
 * backend users with permission.
 */
final readonly class ModelStorage
{
    private const HUB = 'https://huggingface.co/';

    private const GEMMA = 'onnx-community/gemma-4-E2B-it-ONNX/resolve/6f21c99d7e18237f8d2ce92aadfdbfeba877f63a/';
    private const SDXS = 'skillsafeai/sdxs-512-dreamshaper-onnx-webgpu/resolve/b23bf8f4f809a0beb6d095bf52b5854e0b66caef/';
    private const CLIP = 'openai/clip-vit-large-patch14/resolve/32bd64288804d66eefd0ccbe215aa642df71cc41/';

    /** target file => [path on the hub, sha256 or ''] */
    public const MODELS = [
        'text' => [
            'id' => 'gemma-4-e2b-q4-1',
            'title' => 'Gemma 4 E2B (Google, Apache 2.0)',
            'bytes' => 3650000000,
            'files' => [
                'config.json' => [self::GEMMA . 'config.json', ''],
                'generation_config.json' => [self::GEMMA . 'generation_config.json', 'e6a0b50de21a511f15ac4857b7f227f68ee60ecb1f11255d07b75e0bdc60e155'],
                'tokenizer.json' => [self::GEMMA . 'tokenizer.json', '47bd35616c7c782aaca6ccf48c75f3461d5877170984b8836b375107d0a9f566'],
                'tokenizer_config.json' => [self::GEMMA . 'tokenizer_config.json', '175c298b7bedbe83b3f2d6eecdc1fc9058cb4ff6d9f115c5990bc82d96336b9e'],
                'chat_template.jinja' => [self::GEMMA . 'chat_template.jinja', '781d10940fbc44be40064b5d43a056fc486c84ceaa55538226368b57314132bf'],
                'onnx/decoder_model_merged_q4.onnx' => [self::GEMMA . 'onnx/decoder_model_merged_q4.onnx', 'c6edb929bf342c524728d37efd400285ee71525e8fe64ff996341f78c3e577d2'],
                'onnx/decoder_model_merged_q4.onnx_data' => [self::GEMMA . 'onnx/decoder_model_merged_q4.onnx_data', 'b879fe4b946c9b9ff6acb60f7c5eda3d2c9c4df8625895feb2d1e269002f0345'],
                'onnx/embed_tokens_q4.onnx_data' => [self::GEMMA . 'onnx/embed_tokens_q4.onnx_data', '40fa957d9988b8a0160c8b0eb5c3f781a237627e9f7153f30514a4ffb2e62888'],
            ],
        ],
        'picture' => [
            'id' => 'sdxs-512-1',
            'title' => 'SDXS-512-DreamShaper (CreativeML Open RAIL++-M, with use restrictions)',
            'bytes' => 883000000,
            'files' => [
                'text_encoder.onnx' => [self::SDXS . 'text_encoder.onnx', '73464847bad29badc218bf9f0d285f36b92ddccd6b874643d2a2d31766870e83'],
                'unet.onnx' => [self::SDXS . 'unet.onnx', 'f81dc16670944fead5561851a06038a21c23779760065249274801f47896ece7'],
                'vae_decoder.onnx' => [self::SDXS . 'vae_decoder.onnx', '75c5e431703b1d87bcc44f5610b49f6b73594b09857a2263958123afe0be7190'],
                'tokenizer.json' => [self::CLIP . 'tokenizer.json', 'a83e0809aa4c3af7208b2df632a7a69668c6d48775b3c3fe4e1b1199d1f8b8f4'],
            ],
        ],
    ];

    /** Word table of Gemma: 262144 tokens, six tables one after the other (bytes per token) */
    private const TOKENS = 262144;
    private const TABLES = [768, 192, 24, 4480, 1120, 140];

    public function __construct(private Settings $settings, private RequestFactory $requestFactory) {}

    public function directory(string $model): string
    {
        return $this->settings->modelPath() . '/' . self::MODELS[$model]['id'];
    }

    /** @return array{id: string, files: array<string, int>}|null null = not installed */
    public function manifest(string $model): ?array
    {
        $file = $this->directory($model) . '/manifest.json';
        return is_file($file) ? json_decode((string)file_get_contents($file), true) : null;
    }

    /** Absolute path of a model file; only files named in the manifest. */
    public function file(string $model, string $name): ?string
    {
        if (!isset(self::MODELS[$model]) || !isset($this->manifest($model)['files'][$name])) {
            return null;
        }
        return $this->directory($model) . '/' . $name;
    }

    /**
     * @param string $source folder with already downloaded original files ('' = download)
     * @param \Closure(string): void $log
     */
    public function install(string $model, string $source, \Closure $log): void
    {
        if ($this->manifest($model) !== null) {
            $log('Already installed: ' . $this->directory($model));
            return;
        }
        $target = $this->directory($model);
        GeneralUtility::mkdir_deep($target . '/onnx');
        $free = disk_free_space($target);
        // the word table exists twice for a moment while it is prepared
        if ($free !== false && $free < self::MODELS[$model]['bytes'] * ($model === 'text' ? 1.5 : 1.05)) {
            throw new \RuntimeException(sprintf('Not enough space in %s (%.1f GB free)', $target, $free / 1e9), 1766000101);
        }
        foreach (self::MODELS[$model]['files'] as $name => [$url, $hash]) {
            $file = $target . '/' . $name;
            if ($name === 'onnx/embed_tokens_q4.onnx_data' && is_file($target . '/embeddings.bin')) {
                continue;
            }
            if (!is_file($file)) {
                $log('Get ' . $name . ' …');
                if ($source !== '') {
                    $original = rtrim($source, '/') . '/' . $name;
                    if (!is_file($original) || !copy($original, $file . '.part')) {
                        throw new \RuntimeException('File missing: ' . $original, 1766000102);
                    }
                } else {
                    $this->download(self::HUB . $url, $file . '.part');
                }
                if ($hash !== '' && !hash_equals($hash, (string)hash_file('sha256', $file . '.part'))) {
                    unlink($file . '.part');
                    throw new \RuntimeException('Wrong checksum: ' . $name, 1766000103);
                }
                rename($file . '.part', $file);
            }
        }
        $private = GeneralUtility::getFileAbsFileName('EXT:redaktionshelfer/Resources/Private/Model/');
        if ($model === 'text') {
            $log('Prepare the word table …');
            $this->prepareWordTable($target . '/onnx/embed_tokens_q4.onnx_data', $target . '/embeddings.bin');
            copy($private . 'embed_tokens.onnx', $target . '/onnx/embed_tokens.onnx');
            $config = json_decode((string)file_get_contents($target . '/config.json'), true, 512, JSON_THROW_ON_ERROR);
            $config['transformers.js_config']['use_external_data_format'] = ['decoder_model_merged_q4.onnx' => 1];
            file_put_contents($target . '/config.json', json_encode($config, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_PRESERVE_ZERO_FRACTION));
        } else {
            copy($private . 'clip_tokenizer_config.json', $target . '/tokenizer_config.json');
            rmdir($target . '/onnx');
        }
        $files = [];
        $iterator = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($target, \FilesystemIterator::SKIP_DOTS));
        foreach ($iterator as $entry) {
            $files[substr($entry->getPathname(), strlen($target) + 1)] = $entry->getSize();
        }
        ksort($files);
        file_put_contents($target . '/manifest.json', json_encode(['id' => self::MODELS[$model]['id'], 'files' => $files], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
        $log(sprintf('Ready: %s (%.1f GB)', $target, array_sum($files) / 1e9));
    }

    /** Removes only the folders of the known models, never the parent folder with foreign files. */
    public function remove(string $model): bool
    {
        $directory = $this->directory($model);
        $done = is_dir($directory) && GeneralUtility::rmdir($directory, true);
        if (is_dir($this->settings->modelPath())) {
            @rmdir($this->settings->modelPath()); // only when empty
        }
        return $done;
    }

    private function download(string $url, string $file): void
    {
        $offset = is_file($file) ? (int)filesize($file) : 0; // go on after an interruption
        // read as a stream: with a "sink" the body of the redirect would end up in the file, too
        $response = $this->requestFactory->request($url, 'GET', [
            'stream' => true,
            'headers' => $offset > 0 ? ['Range' => 'bytes=' . $offset . '-'] : [],
            'timeout' => 0,
            'read_timeout' => 60,
            'connect_timeout' => 20,
            'http_errors' => false,
        ]);
        $status = $response->getStatusCode();
        if ($status === 416) {
            return; // the part was already complete; the checksum decides
        }
        if (!in_array($status, [200, 206], true)) {
            throw new \RuntimeException('HTTP ' . $status . ': ' . $url, 1766000104);
        }
        $handle = fopen($file, $status === 206 ? 'ab' : 'wb'); // 200: the server starts again
        $body = $response->getBody();
        while (!$body->eof()) {
            $data = $body->read(1048576);
            if (fwrite($handle, $data) !== strlen($data)) {
                throw new \RuntimeException('Cannot write ' . $file, 1766000107);
            }
        }
        fclose($handle);
        $length = (int)$response->getHeaderLine('Content-Length');
        clearstatcache(true, $file);
        if ($length > 0 && filesize($file) !== $length + ($status === 206 ? $offset : 0)) {
            throw new \RuntimeException('Download interrupted, please start the command again: ' . basename($file), 1766000108);
        }
    }

    /**
     * Six tables -> one record per token, so that the browser reads a token with a single
     * access to its disk instead of keeping 1.76 GB in the memory of the graphics card.
     */
    private function prepareWordTable(string $source, string $target): void
    {
        if (!is_file($target)) {
            if (filesize($source) !== self::TOKENS * array_sum(self::TABLES)) {
                throw new \RuntimeException('Unexpected size of the word table', 1766000105);
            }
            $handles = [];
            $offset = 0;
            foreach (self::TABLES as $i => $bytes) {
                $handles[$i] = fopen($source, 'rb');
                fseek($handles[$i], $offset);
                $offset += self::TOKENS * $bytes;
            }
            $out = fopen($target . '.part', 'wb');
            for ($step = 2048, $token = 0; $token < self::TOKENS; $token += $step) {
                $blocks = [];
                foreach (self::TABLES as $i => $bytes) {
                    $blocks[$i] = str_split((string)stream_get_contents($handles[$i], $step * $bytes), $bytes);
                }
                $records = '';
                for ($i = 0; $i < $step; $i++) {
                    $records .= $blocks[0][$i] . $blocks[1][$i] . $blocks[2][$i] . $blocks[3][$i] . $blocks[4][$i] . $blocks[5][$i];
                }
                if (fwrite($out, $records) !== strlen($records)) {
                    throw new \RuntimeException('Cannot write ' . $target, 1766000106);
                }
            }
            array_map('fclose', [...$handles, $out]);
            rename($target . '.part', $target);
        }
        @unlink($source);
    }
}
