<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Mail;

/** Text and pictures of a mail (RFC 5322 / MIME), no further dependency. */
final readonly class MimeMessage
{
    /** @param list<array{name: string, mime: string, data: string}> $pictures */
    private function __construct(public string $from, public string $subject, public string $date, public string $text, public array $pictures) {}

    public static function parse(string $raw): self
    {
        [$headers, $body] = self::split($raw);
        $plain = $html = $pictures = [];
        self::walk($headers, $body, $plain, $html, $pictures, 0);
        $text = trim(implode("\n\n", $plain)) ?: trim(self::htmlToText(implode("\n", $html)));
        return new self(self::address($headers['from'] ?? ''), self::decode($headers['subject'] ?? ''), $headers['date'] ?? '', $text, $pictures);
    }

    /** address of the sender, lower case; '' when it is not unambiguous */
    private static function address(string $from): string
    {
        $from = (string)preg_replace('/"(?:[^"\\\\]|\\\\.)*"/', '', $from); // display names may contain a false address
        if (preg_match_all('/<([^<>\s]+@[^<>\s]+)>/', $from, $m)) {
            return count($m[1]) === 1 ? mb_strtolower($m[1][0]) : '';
        }
        $from = trim($from);
        return filter_var($from, FILTER_VALIDATE_EMAIL) ? mb_strtolower($from) : '';
    }

    /** @return array{array<string, string>, string} */
    private static function split(string $raw): array
    {
        $parts = preg_split('/\r?\n\r?\n/', $raw, 2);
        $headers = [];
        foreach (explode("\n", (string)preg_replace('/\r?\n[ \t]+/', ' ', $parts[0])) as $line) {
            if (preg_match('/^([\w-]+):\s*(.*?)\s*$/', $line, $m)) {
                $headers[strtolower($m[1])] ??= $m[2];
            }
        }
        return [$headers, $parts[1] ?? ''];
    }

    private static function walk(array $headers, string $body, array &$plain, array &$html, array &$pictures, int $depth): void
    {
        $type = strtolower(trim(explode(';', $headers['content-type'] ?? 'text/plain')[0]));
        if (str_starts_with($type, 'multipart/')) {
            $boundary = self::parameter($headers['content-type'], 'boundary');
            if ($boundary === '' || $depth > 10) {
                return;
            }
            $parts = preg_split('/(?:^|\r?\n)--' . preg_quote($boundary, '/') . '(?:--)?[ \t]*(?=\r?\n|$)/', $body) ?: [];
            foreach (array_slice($parts, 1) as $part) {
                $part = (string)preg_replace('/^\r?\n/', '', $part);
                if (trim($part) !== '') {
                    [$partHeaders, $partBody] = self::split($part);
                    self::walk($partHeaders, $partBody, $plain, $html, $pictures, $depth + 1);
                }
            }
            return;
        }
        $data = match (strtolower(trim($headers['content-transfer-encoding'] ?? ''))) {
            'base64' => (string)base64_decode((string)preg_replace('/\s+/', '', $body)),
            'quoted-printable' => quoted_printable_decode($body),
            default => $body,
        };
        $disposition = $headers['content-disposition'] ?? '';
        if (in_array($type, ['image/jpeg', 'image/png', 'image/webp'], true)) {
            $name = self::decode(self::parameter($disposition, 'filename') ?: self::parameter($headers['content-type'], 'name'));
            $pictures[] = ['name' => $name ?: 'foto', 'mime' => $type, 'data' => $data];
        } elseif (!preg_match('/^\s*attachment/i', $disposition) && in_array($type, ['text/plain', 'text/html'], true)) {
            $data = self::toUtf8($data, self::parameter($headers['content-type'] ?? '', 'charset'));
            $type === 'text/plain' ? $plain[] = $data : $html[] = $data;
        }
    }

    private static function parameter(string $header, string $name): string
    {
        // RFC 2231: name*=utf-8''B%C3%BCro.jpg, long values in parts name*0*=, name*1*=
        if (preg_match_all('/;\s*' . $name . '(?:\*\d+)?(\*?)\s*=\s*(?:"([^"]*)"|([^;\s]+))/i', $header, $m, PREG_SET_ORDER) === false || $m === []) {
            return '';
        }
        $value = '';
        $charset = 'utf-8';
        foreach ($m as $i => $part) {
            $text = $part[2] !== '' ? $part[2] : ($part[3] ?? '');
            if ($part[1] === '*') {
                if ($i === 0 && preg_match("/^([^']*)'[^']*'(.*)$/", $text, $extended)) {
                    [, $charset, $text] = $extended;
                }
                $text = rawurldecode($text);
            }
            $value .= $text;
        }
        return self::toUtf8($value, $charset);
    }

    private static function decode(string $value): string
    {
        $value = (string)preg_replace('/(\?=)\s+(=\?)/', '$1$2', $value);
        $value = (string)preg_replace_callback('/=\?([^?*]+)(?:\*[^?]*)?\?([BQ])\?([^?]*)\?=/i', static fn(array $m): string => self::toUtf8(
            strtoupper($m[2]) === 'B' ? (string)base64_decode($m[3]) : quoted_printable_decode(str_replace('_', ' ', $m[3])),
            $m[1]
        ), $value);
        return self::toUtf8($value, 'utf-8');
    }

    private static function toUtf8(string $value, string $charset): string
    {
        $charset = strtolower($charset) ?: 'utf-8';
        if (!in_array($charset, ['utf-8', 'us-ascii'], true)) {
            $value = @iconv($charset, 'UTF-8//IGNORE', $value) ?: $value;
        }
        return mb_check_encoding($value, 'UTF-8') ? $value : mb_convert_encoding($value, 'UTF-8', 'Windows-1252');
    }

    private static function htmlToText(string $html): string
    {
        $html = (string)preg_replace('#<(style|script|head)\b.*?</\1>#is', '', $html);
        $html = (string)preg_replace('#<(br|/p|/div|/li|/tr|/h[1-6])\b[^>]*>#i', "\n", $html);
        $text = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        return (string)preg_replace(['/[ \t\x{00A0}]+/u', '/ ?\n ?/', '/\n{3,}/'], [' ', "\n", "\n\n"], $text);
    }
}
